// Maszyna stanów wymiany 2 kodów QR (3 kroki) + paragony dla Centrali.
// Strumień 1 (stage1), moduł 10.
//
//   Krok 1 (Terminal): merchantCreateRequest       -> QR #1 = QrFrame(PaymentRequest, gossip terminala)
//   Krok 2 (Klient):   clientParseRequest           -> ekran potwierdzenia (sklep + kwota)
//                      clientProcessRequestAndSign  -> QR #2 = QrFrame(PaymentReceipt, carried_gossip)
//   Krok 3 (Terminal): merchantVerifyAndCommit      -> ZIELONY / CZERWONY ekran
//
// Funkcje są czyste względem stanu: przyjmują stan, zwracają nowy stan do zapisania w IndexedDB.
// Czas jest zawsze przekazywany jawnie (nowSec / nowMs) — testowalność i zegar terminala.

import {
  GENESIS_TX_HASH_HEX,
  GOSSIP_PAYLOAD_MAX_BYTES,
  MERCHANT_NONCE_BYTES,
  QR_FRAME_MAX_RAW_BYTES,
  QR_PREFIX,
  RAW_PUBKEY_BYTES,
  RX_SALT_BYTES,
  SHORT_HASH_BYTES,
  WALLET_ID_BYTES,
} from "./constants.js";
import { CrdtGossipStore, emptyCrdtJson } from "./crdt.js";
import {
  computeRxNullifier,
  computeTxHash,
  computeWalletIdShort,
  createSignedEnvelope,
  importRawPubKey,
  randomBytes,
  verifyAndOpenEnvelope,
} from "./crypto.js";
import type { TrustAnchors } from "./crypto.js";
import {
  PayloadType,
  ProductCategory,
  bytesEqual,
  decodeEnvelope,
  decodeQrFrame,
  encodeEnvelope,
  encodeQrFrame,
  envelopeFromB64Url,
  envelopeToB64Url,
  fromBase64Url,
  fromHex,
  pb,
  qrFrameRawSize,
  toBase64Url,
  toHex,
} from "./proto.js";
import type { DistrictFlowEdge, QrFrame, SignedEnvelope } from "./proto.js";
import { ErrorCode } from "./types.js";
import type {
  ClientPaymentPrompt,
  ClientWalletState,
  CommitResult,
  FlowKey,
  IssueCertResponse,
  MergeResult,
  OpenedReceipt,
  PendingMerchantRequest,
  Result,
  SettlementLogEntry,
  StoredPrescription,
  TerminalState,
} from "./types.js";

/** Tożsamość terminala potrzebna do podpisywania (klucz prywatny demo z seed.ts). */
export interface MerchantContext {
  merchantId: number;
  districtId: number;
  privateKey: CryptoKey;
}

/** Tożsamość urządzenia klienta (klucz prywatny extractable: false z IndexedDB). */
export interface ClientContext {
  privateKey: CryptoKey;
  publicKeyRaw: Uint8Array; // 65 B
}

// ---------------------------------------------------------------------------
// Stan początkowy
// ---------------------------------------------------------------------------

/** Nowy, pusty stan terminala. */
export function createTerminalState(merchantId: number, districtId: number): TerminalState {
  return {
    merchantId,
    districtId,
    crdt: emptyCrdtJson(),
    flowCounts: {},
    pendingRequest: null,
  };
}

/**
 * Buduje stan portfela z odpowiedzi POST /api/certificates/issue: weryfikuje podpis CA na certyfikacie
 * i receptach, sprawdza zgodność client_pubkey z kluczem urządzenia. txSeq = 0, prevTxHash = genesis.
 *
 * Odnowienie: Centrala zwraca ten sam wallet_id dla tego samego telefonu, dopóki portfel jest ważny.
 * Jeśli `previous` ma ten sam wallet_id, stan wydatków (txSeq, prevTxHash, suma, pendingTx, gossip, wydane
 * e-Recepty) jest przenoszony — inaczej numeracja zaczęłaby się od 1 i uczciwy klient wywołałby fork.
 */
export async function createClientWalletState(
  profileId: string,
  issued: IssueCertResponse,
  client: ClientContext,
  trust: TrustAnchors,
  previous?: ClientWalletState | null,
): Promise<Result<ClientWalletState>> {
  let certEnv: SignedEnvelope;
  try {
    certEnv = envelopeFromB64Url(issued.walletCertEnvelopeB64Url);
  } catch {
    return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Invalid walletCertEnvelopeB64Url" };
  }

  const certPayloadRes = await verifyAndOpenEnvelope(certEnv, PayloadType.PAYLOAD_WALLET_CERT, trust);
  if (!certPayloadRes.ok) {
    return certPayloadRes;
  }

  let cert: ReturnType<typeof pb.WalletCertificate.decode>;
  try {
    cert = pb.WalletCertificate.decode(certPayloadRes.value);
  } catch {
    return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Invalid WalletCertificate protobuf" };
  }

  if (
    !cert.wallet_id ||
    cert.wallet_id.length !== WALLET_ID_BYTES ||
    !cert.client_pubkey ||
    cert.client_pubkey.length !== RAW_PUBKEY_BYTES
  ) {
    return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "WalletCertificate invalid field lengths" };
  }

  if (!bytesEqual(cert.client_pubkey, client.publicKeyRaw)) {
    return {
      ok: false,
      error: ErrorCode.INVALID_SIGNATURE,
      detail: "Certificate client_pubkey does not match device public key",
    };
  }

  const prescriptions: StoredPrescription[] = [];
  for (const rxB64Url of issued.prescriptionsB64Url) {
    let rxEnv: SignedEnvelope;
    try {
      rxEnv = envelopeFromB64Url(rxB64Url);
    } catch {
      return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Invalid prescription envelope" };
    }
    const rxPayloadRes = await verifyAndOpenEnvelope(rxEnv, PayloadType.PAYLOAD_RX_CERT, trust);
    if (!rxPayloadRes.ok) {
      return rxPayloadRes;
    }
    let rx: ReturnType<typeof pb.PrescriptionCertificate.decode>;
    try {
      rx = pb.PrescriptionCertificate.decode(rxPayloadRes.value);
    } catch {
      return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Invalid PrescriptionCertificate protobuf" };
    }
    if (!rx.prescription_id || !rx.salt || rx.salt.length !== RX_SALT_BYTES) {
      return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Invalid PrescriptionCertificate fields" };
    }
    prescriptions.push({
      envelopeB64Url: rxB64Url,
      prescriptionId: rx.prescription_id,
      drugLabel: rx.drug_label,
      validUntilSec: Number(rx.valid_until_sec),
      dispensed: false,
    });
  }

  const walletId = toHex(cert.wallet_id);
  const walletIdShortHex = toHex(await computeWalletIdShort(cert.wallet_id));

  const carried = previous && previous.walletId === walletId ? previous : null;
  if (carried) {
    const dispensed = new Set(carried.prescriptions.filter((p) => p.dispensed).map((p) => p.prescriptionId));
    for (const p of prescriptions) p.dispensed = dispensed.has(p.prescriptionId);
  }

  return {
    ok: true,
    value: {
      profileId,
      walletId,
      walletIdShortHex,
      walletCertEnvelopeB64Url: issued.walletCertEnvelopeB64Url,
      clientPubkeyB64Url: toBase64Url(client.publicKeyRaw),
      tier: cert.tier === 2 ? 2 : 1,
      maxTotalGrosze: cert.max_total_grosze,
      maxTxGrosze: cert.max_tx_grosze,
      validUntilSec: Number(cert.valid_until_sec),
      txSeq: carried?.txSeq ?? 0,
      prevTxHashHex: carried?.prevTxHashHex ?? GENESIS_TX_HASH_HEX,
      cumulativeSpentGrosze: carried?.cumulativeSpentGrosze ?? 0,
      pendingTx: carried?.pendingTx ?? null,
      prescriptions,
      carriedGossipB64Url: carried?.carriedGossipB64Url ?? null,
    },
  };
}

// ---------------------------------------------------------------------------
// Krok 1 — Terminal
// ---------------------------------------------------------------------------

/**
 * Losuje 8 B merchant_nonce, podpisuje PaymentRequest i GossipBatch (buildOutboundBatch),
 * zwraca tekst QR #1 i nowy stan z `pendingRequest` (poprzednie żądanie traci ważność).
 */
export async function merchantCreateRequest(
  merchant: MerchantContext,
  state: TerminalState,
  input: { amountGrosze: number; category: ProductCategory },
  nowSec: number,
  nowMs: number,
): Promise<{
  qrText: string;
  frameRawBytes: number;
  gossipRecordCount: number;
  nextState: TerminalState;
  pending: PendingMerchantRequest;
}> {
  const nonce = randomBytes(MERCHANT_NONCE_BYTES);
  const reqBytes = pb.PaymentRequest.encode({
    merchant_id: merchant.merchantId,
    merchant_nonce: nonce,
    amount_grosze: input.amountGrosze,
    category: input.category,
    merchant_timestamp_sec: nowSec,
  }).finish();

  const primaryEnv = await createSignedEnvelope(
    PayloadType.PAYLOAD_PAYMENT_REQUEST,
    merchant.merchantId,
    null,
    reqBytes,
    merchant.privateKey,
  );

  const store = CrdtGossipStore.fromJSON(state.crdt);
  // Budżet payloadu GossipBatch dobrany tak, by po opakowaniu (koperta + podpis ~76 B)
  // zmieścił się razem ze zwykłym PaymentReceipt (~355 B) w budżecie QR_FRAME_MAX_RAW_BYTES (650 B).
  const outboundBudget = Math.min(GOSSIP_PAYLOAD_MAX_BYTES, 205);
  const batch = store.buildOutboundBatch(merchant.districtId, outboundBudget);
  const gossipRecordCount = (batch.wallet_records?.length ?? 0) + (batch.rx_records?.length ?? 0);
  const batchBytes = pb.GossipBatch.encode(batch).finish();

  const gossipEnv = await createSignedEnvelope(
    PayloadType.PAYLOAD_GOSSIP_BATCH,
    merchant.merchantId,
    null,
    batchBytes,
    merchant.privateKey,
  );

  const frame: QrFrame = { primary: primaryEnv, gossip: gossipEnv };
  const frameRawBytes = qrFrameRawSize(frame);
  const qrText = encodeQrFrame(frame);

  const pending: PendingMerchantRequest = {
    merchantNonceHex: toHex(nonce),
    amountGrosze: input.amountGrosze,
    category: input.category,
    merchantTimestampSec: nowSec,
    qrText,
    createdAtMs: nowMs,
  };

  return {
    qrText,
    frameRawBytes,
    gossipRecordCount,
    nextState: {
      ...state,
      pendingRequest: pending,
    },
    pending,
  };
}

// ---------------------------------------------------------------------------
// Krok 2 — Klient
// ---------------------------------------------------------------------------

/**
 * Dekoduje QR #1, weryfikuje podpis terminala z katalogu (PaymentRequest) i niezależnie gossip
 * (niepoprawny gossip -> gossipB64Url = null, bez blokowania płatności).
 * Błędy: MALFORMED_FRAME, MERCHANT_UNKNOWN, INVALID_SIGNATURE,
 *        TX_LIMIT_EXCEEDED (amount > max_tx), WALLET_LIMIT_EXCEEDED (cumulative + amount > max_total),
 *        EXPIRED_CERTIFICATE (cert klienta wygasł wg nowSec).
 */
export async function clientParseRequest(
  wallet: ClientWalletState,
  qrText: string,
  trust: TrustAnchors,
  nowSec: number,
): Promise<Result<ClientPaymentPrompt>> {
  let frame: QrFrame;
  let frameRawBytes: number;
  try {
    frame = decodeQrFrame(qrText);
    frameRawBytes = fromBase64Url(qrText.slice(QR_PREFIX.length)).length;
  } catch {
    return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Invalid QR #1 frame" };
  }

  if (!frame.primary) {
    return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Missing primary envelope in QR #1" };
  }

  const reqPayloadRes = await verifyAndOpenEnvelope(frame.primary, PayloadType.PAYLOAD_PAYMENT_REQUEST, trust);
  if (!reqPayloadRes.ok) {
    return reqPayloadRes;
  }

  let req: ReturnType<typeof pb.PaymentRequest.decode>;
  try {
    req = pb.PaymentRequest.decode(reqPayloadRes.value);
  } catch {
    return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Invalid PaymentRequest protobuf" };
  }

  if (req.merchant_id !== frame.primary.signer_id) {
    return {
      ok: false,
      error: ErrorCode.INVALID_SIGNATURE,
      detail: "PaymentRequest merchant_id does not match envelope signer_id",
    };
  }

  if (!req.merchant_nonce || req.merchant_nonce.length !== MERCHANT_NONCE_BYTES) {
    return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Invalid merchant_nonce length" };
  }

  const merchantEntry = trust.merchants.get(req.merchant_id)?.entry;
  if (!merchantEntry) {
    return { ok: false, error: ErrorCode.MERCHANT_UNKNOWN, detail: `Unknown merchant ${req.merchant_id}` };
  }

  if (req.category === ProductCategory.CATEGORY_PRESCRIPTION && merchantEntry.merchantType !== "PHARMACY") {
    return {
      ok: false,
      error: ErrorCode.MALFORMED_FRAME,
      detail: "Only PHARMACY merchants may request CATEGORY_PRESCRIPTION",
    };
  }

  if (wallet.validUntilSec <= nowSec) {
    return { ok: false, error: ErrorCode.EXPIRED_CERTIFICATE, detail: "Wallet certificate expired" };
  }

  if (req.amount_grosze > wallet.maxTxGrosze) {
    return { ok: false, error: ErrorCode.TX_LIMIT_EXCEEDED, detail: "Amount exceeds max_tx_grosze" };
  }

  const merchantNonceHex = toHex(req.merchant_nonce);
  const isRetryForPending =
    wallet.pendingTx !== null &&
    wallet.pendingTx.merchantNonceHex === merchantNonceHex &&
    wallet.pendingTx.merchantId === req.merchant_id &&
    wallet.pendingTx.amountGrosze === req.amount_grosze;

  if (!isRetryForPending && wallet.cumulativeSpentGrosze + req.amount_grosze > wallet.maxTotalGrosze) {
    return { ok: false, error: ErrorCode.WALLET_LIMIT_EXCEEDED, detail: "Amount exceeds max_total_grosze" };
  }

  let gossipB64Url: string | null = null;
  let gossipRecordCount = 0;
  if (frame.gossip) {
    const gossipRes = await verifyAndOpenEnvelope(frame.gossip, PayloadType.PAYLOAD_GOSSIP_BATCH, trust);
    if (gossipRes.ok) {
      try {
        const batch = pb.GossipBatch.decode(gossipRes.value);
        gossipB64Url = envelopeToB64Url(frame.gossip);
        gossipRecordCount = (batch.wallet_records?.length ?? 0) + (batch.rx_records?.length ?? 0);
      } catch {
        // Błędny payload gossipu ignorujemy bez blokowania płatności.
        gossipB64Url = null;
        gossipRecordCount = 0;
      }
    }
  }

  return {
    ok: true,
    value: {
      merchantId: req.merchant_id,
      merchantName: merchantEntry.name,
      merchantType: merchantEntry.merchantType,
      districtName: merchantEntry.districtName,
      amountGrosze: req.amount_grosze,
      category: req.category,
      merchantNonceHex,
      merchantTimestampSec: Number(req.merchant_timestamp_sec),
      gossipB64Url,
      frameRawBytes,
      gossipRecordCount,
    },
  };
}

/**
 * Po kliknięciu „Zatwierdź”: podpisuje PaymentReceipt (tx_seq + 1, cumulative + amount, prev_tx_hash,
 * opcjonalnie prescription_cert dla `prescriptionId`), buduje QR #2 = QrFrame(receipt, carriedGossip)
 * i zwraca nowy stan z `pendingTx` (carriedGossip zostaje podmieniony na gossip z promptu).
 * Jeśli istnieje `pendingTx` dla tego samego merchant_nonce — zwraca jego identyczny `qrText` (idempotencja).
 */
export async function clientProcessRequestAndSign(
  wallet: ClientWalletState,
  prompt: ClientPaymentPrompt,
  client: ClientContext,
  opts: { prescriptionId?: string },
  nowMs: number,
): Promise<{ qrText: string; frameRawBytes: number; nextWallet: ClientWalletState }> {
  if (wallet.pendingTx && wallet.pendingTx.merchantNonceHex === prompt.merchantNonceHex) {
    const frameRawBytes = fromBase64Url(wallet.pendingTx.qrText.slice(QR_PREFIX.length)).length;
    return {
      qrText: wallet.pendingTx.qrText,
      frameRawBytes,
      nextWallet: wallet,
    };
  }

  let prescriptionCertEnv: SignedEnvelope | null = null;
  if (opts.prescriptionId !== undefined) {
    const rx = wallet.prescriptions.find((p) => p.prescriptionId === opts.prescriptionId);
    if (!rx) {
      throw new Error(`Prescription not found in wallet: ${opts.prescriptionId}`);
    }
    prescriptionCertEnv = envelopeFromB64Url(rx.envelopeB64Url);
  }

  const nextTxSeq = wallet.txSeq + 1;
  const nextCumulative = wallet.cumulativeSpentGrosze + prompt.amountGrosze;
  const walletCertEnv = envelopeFromB64Url(wallet.walletCertEnvelopeB64Url);

  const receiptPayload = pb.PaymentReceipt.encode({
    wallet_cert: walletCertEnv,
    merchant_id: prompt.merchantId,
    merchant_nonce: fromHex(prompt.merchantNonceHex),
    amount_grosze: prompt.amountGrosze,
    cumulative_spent_grosze: nextCumulative,
    category: prompt.category,
    tx_seq: nextTxSeq,
    prev_tx_hash: fromHex(wallet.prevTxHashHex),
    prescription_cert: prescriptionCertEnv,
    merchant_timestamp_sec: prompt.merchantTimestampSec,
  }).finish();

  const txHashHex = toHex(await computeTxHash(receiptPayload));
  const receiptEnv = await createSignedEnvelope(
    PayloadType.PAYLOAD_PAYMENT_RECEIPT,
    0,
    client.publicKeyRaw,
    receiptPayload,
    client.privateKey,
  );

  const oldGossipEnv = wallet.carriedGossipB64Url ? envelopeFromB64Url(wallet.carriedGossipB64Url) : null;
  let frame: QrFrame = { primary: receiptEnv, gossip: oldGossipEnv };
  let frameRawBytes = qrFrameRawSize(frame);
  // Twardy bezpiecznik budżetu 650 B (np. gdy paragon niesie prescription_cert + duży gossip):
  // w tej jednej ramce pomijamy old_gossip, żeby kod QR był zawsze skanowalny w półmroku.
  if (oldGossipEnv !== null && frameRawBytes > QR_FRAME_MAX_RAW_BYTES) {
    frame = { primary: receiptEnv, gossip: null };
    frameRawBytes = qrFrameRawSize(frame);
  }
  const qrText = encodeQrFrame(frame);

  const updatedPrescriptions =
    opts.prescriptionId !== undefined
      ? wallet.prescriptions.map((p) =>
          p.prescriptionId === opts.prescriptionId ? { ...p, dispensed: true } : p,
        )
      : wallet.prescriptions;

  const nextWallet: ClientWalletState = {
    ...wallet,
    txSeq: nextTxSeq,
    prevTxHashHex: txHashHex,
    cumulativeSpentGrosze: nextCumulative,
    pendingTx: {
      merchantId: prompt.merchantId,
      merchantName: prompt.merchantName,
      merchantNonceHex: prompt.merchantNonceHex,
      amountGrosze: prompt.amountGrosze,
      category: prompt.category,
      prescriptionId: opts.prescriptionId,
      txSeq: nextTxSeq,
      txHashHex,
      qrText,
      nextCarriedGossipB64Url: prompt.gossipB64Url,
      createdAtMs: nowMs,
    },
    prescriptions: updatedPrescriptions,
    carriedGossipB64Url: prompt.gossipB64Url,
  };

  return { qrText, frameRawBytes, nextWallet };
}

/**
 * „Anuluj (wycofaj numer tx)”: czyści `pendingTx`, cofa cumulativeSpent o kwotę anulowanej tx,
 * przywraca ewentualną e-Receptę na `dispensed: false`, ale NIE cofa txSeq (spalony numer —
 * terminale akceptują skoki tx_seq > known_max_tx_seq).
 */
export function clientCancelPending(wallet: ClientWalletState): ClientWalletState {
  if (!wallet.pendingTx) {
    return wallet;
  }
  const cancelledRxId = wallet.pendingTx.prescriptionId;
  return {
    ...wallet,
    cumulativeSpentGrosze: Math.max(0, wallet.cumulativeSpentGrosze - wallet.pendingTx.amountGrosze),
    prescriptions: cancelledRxId
      ? wallet.prescriptions.map((p) => (p.prescriptionId === cancelledRxId ? { ...p, dispensed: false } : p))
      : wallet.prescriptions,
    pendingTx: null,
  };
}

// ---------------------------------------------------------------------------
// Krok 3 — Terminal
// ---------------------------------------------------------------------------

/**
 * Wszystkie niezmienniki Kroku 3 (Technical Plan §3, pkt 1–9): certyfikat CA + ważność,
 * wiązanie signer_pubkey == cert.client_pubkey, podpis klienta, zgodność z `pendingRequest`
 * (jednorazowy nonce — zużywany przy każdym wyniku poza MALFORMED_FRAME), limity, scalenie
 * old_gossip (+ flowCounts przy innej dzielnicy), CRDT (fork / limit / rx_nullifier).
 */
export async function merchantVerifyAndCommit(
  merchant: MerchantContext,
  state: TerminalState,
  qrText: string,
  trust: TrustAnchors,
  nowSec: number,
  nowMs: number,
): Promise<CommitResult> {
  let frame: QrFrame;
  try {
    frame = decodeQrFrame(qrText);
  } catch {
    return {
      ok: false,
      error: ErrorCode.MALFORMED_FRAME,
      detail: "Invalid QR #2 frame",
      nextState: state,
    };
  }

  if (!frame.primary) {
    return {
      ok: false,
      error: ErrorCode.MALFORMED_FRAME,
      detail: "Missing primary envelope in QR #2",
      nextState: state,
    };
  }

  const openRes = await openPaymentReceipt(frame.primary, trust, nowSec);
  if (!openRes.ok) {
    if (openRes.error === ErrorCode.MALFORMED_FRAME) {
      return {
        ok: false,
        error: ErrorCode.MALFORMED_FRAME,
        detail: openRes.detail,
        nextState: state,
      };
    }
    return {
      ok: false,
      error: openRes.error,
      detail: openRes.detail,
      nextState: { ...state, pendingRequest: null },
    };
  }

  const opened = openRes.value;
  const consumedState: TerminalState = { ...state, pendingRequest: null };

  const pending = state.pendingRequest;
  if (
    !pending ||
    opened.merchantId !== merchant.merchantId ||
    opened.merchantNonceHex !== pending.merchantNonceHex ||
    opened.amountGrosze !== pending.amountGrosze ||
    opened.category !== pending.category
  ) {
    return {
      ok: false,
      error: ErrorCode.NONCE_MISMATCH,
      detail: "Missing or mismatched pendingRequest / nonce / amount / category",
      nextState: consumedState,
    };
  }

  if (opened.amountGrosze > opened.maxTxGrosze) {
    return {
      ok: false,
      error: ErrorCode.TX_LIMIT_EXCEEDED,
      detail: "Receipt amount exceeds cert.max_tx_grosze",
      nextState: consumedState,
    };
  }

  if (opened.cumulativeSpentGrosze > opened.maxTotalGrosze) {
    return {
      ok: false,
      error: ErrorCode.WALLET_LIMIT_EXCEEDED,
      detail: "Receipt cumulative spent exceeds cert.max_total_grosze",
      nextState: consumedState,
    };
  }

  const selfEntry = trust.merchants.get(merchant.merchantId)?.entry;
  const isPharmacy = !selfEntry || selfEntry.merchantType === "PHARMACY";

  if (pending.category === ProductCategory.CATEGORY_PRESCRIPTION) {
    if (!isPharmacy) {
      return {
        ok: false,
        error: ErrorCode.MALFORMED_FRAME,
        detail: "Only PHARMACY merchants may accept CATEGORY_PRESCRIPTION",
        nextState: consumedState,
      };
    }
    if (!opened.rxNullifierHex) {
      return {
        ok: false,
        error: ErrorCode.MALFORMED_FRAME,
        detail: "Missing prescription_cert for CATEGORY_PRESCRIPTION",
        nextState: state,
      };
    }
  }

  if (opened.rxNullifierHex && (!isPharmacy || opened.category !== ProductCategory.CATEGORY_PRESCRIPTION)) {
    return {
      ok: false,
      error: ErrorCode.MALFORMED_FRAME,
      detail: "Prescription certificate is only valid at PHARMACY for CATEGORY_PRESCRIPTION",
      nextState: consumedState,
    };
  }

  const acceptRx = pending.category === ProductCategory.CATEGORY_PRESCRIPTION && isPharmacy;
  const store = CrdtGossipStore.fromJSON(state.crdt);
  let gossipMerge: MergeResult | null = null;
  const nextFlowCounts = { ...state.flowCounts };

  if (frame.gossip) {
    const gossipRes = await verifyAndOpenEnvelope(frame.gossip, PayloadType.PAYLOAD_GOSSIP_BATCH, trust);
    if (gossipRes.ok) {
      try {
        const batch = pb.GossipBatch.decode(gossipRes.value);
        gossipMerge = store.mergeBatch(batch, nowMs);
        if (batch.source_district && batch.source_district !== merchant.districtId) {
          const flowKey: FlowKey = `${batch.source_district}->${merchant.districtId}`;
          nextFlowCounts[flowKey] = (nextFlowCounts[flowKey] ?? 0) + 1;
        }
      } catch {
        // Niepoprawny payload old_gossip jest ignorowany bez blokowania płatności.
      }
    }
  }

  const txCheck = store.checkAndRecordLocalTx(
    {
      walletIdShortHex: opened.walletIdShortHex,
      txSeq: opened.txSeq,
      amountGrosze: opened.amountGrosze,
      cumulativeSpentGrosze: opened.cumulativeSpentGrosze,
      maxTotalGrosze: opened.maxTotalGrosze,
      txHashHex: opened.txHashHex,
      rxNullifierHex: acceptRx ? opened.rxNullifierHex : undefined,
    },
    nowMs,
  );

  const nextState: TerminalState = {
    merchantId: state.merchantId,
    districtId: state.districtId,
    crdt: store.toJSON(),
    flowCounts: nextFlowCounts,
    pendingRequest: null,
  };

  const receiptEnvelopeB64Url = envelopeToB64Url(frame.primary);

  if (!txCheck.ok) {
    if (txCheck.error === ErrorCode.FORK_DETECTED || txCheck.error === ErrorCode.RX_ALREADY_DISPENSED) {
      const logEntry: SettlementLogEntry = {
        merchantId: merchant.merchantId,
        txHashHex: opened.txHashHex,
        receiptEnvelopeB64Url,
        status: "FORK_REJECTED",
        errorCode: txCheck.error,
        amountGrosze: opened.amountGrosze,
        category: opened.category,
        createdAtMs: nowMs,
        synced: false,
      };
      return {
        ok: false,
        error: txCheck.error,
        nextState,
        logEntry,
      };
    }

    return {
      ok: false,
      error: txCheck.error,
      nextState,
    };
  }

  const logEntry: SettlementLogEntry = {
    merchantId: merchant.merchantId,
    txHashHex: opened.txHashHex,
    receiptEnvelopeB64Url,
    status: "ACCEPTED",
    amountGrosze: opened.amountGrosze,
    category: opened.category,
    createdAtMs: nowMs,
    synced: false,
  };

  return {
    ok: true,
    nextState,
    logEntry,
    walletIdShortHex: opened.walletIdShortHex,
    amountGrosze: opened.amountGrosze,
    category: opened.category,
    drugLabel: acceptRx ? opened.drugLabel : undefined,
    gossipMerge,
  };
}

// ---------------------------------------------------------------------------
// Centrala — paragony i synchronizacja
// ---------------------------------------------------------------------------

/**
 * Weryfikuje i rozpakowuje paragon offline (CA cert, wiązanie klucza, podpis klienta, opcjonalna e-Recepta).
 * Używane przez Centralę w POST /api/sync. `nowSec` pominięte = bez sprawdzania wygaśnięcia
 * (Centrala rozlicza paragony przyjęte przed wygaśnięciem certyfikatu).
 */
export async function openPaymentReceipt(
  receiptEnvelope: SignedEnvelope,
  trust: TrustAnchors,
  nowSec?: number,
): Promise<Result<OpenedReceipt>> {
  if (
    !receiptEnvelope ||
    receiptEnvelope.payload_type !== PayloadType.PAYLOAD_PAYMENT_RECEIPT ||
    !receiptEnvelope.payload ||
    receiptEnvelope.payload.length === 0 ||
    !receiptEnvelope.signature ||
    receiptEnvelope.signature.length === 0
  ) {
    return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Invalid receipt envelope structure" };
  }

  let receipt: ReturnType<typeof pb.PaymentReceipt.decode>;
  try {
    receipt = pb.PaymentReceipt.decode(receiptEnvelope.payload);
  } catch {
    return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Invalid PaymentReceipt protobuf" };
  }

  if (!receipt.wallet_cert) {
    return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Missing wallet_cert in PaymentReceipt" };
  }

  const certPayloadRes = await verifyAndOpenEnvelope(receipt.wallet_cert, PayloadType.PAYLOAD_WALLET_CERT, trust);
  if (!certPayloadRes.ok) {
    return certPayloadRes;
  }

  let cert: ReturnType<typeof pb.WalletCertificate.decode>;
  try {
    cert = pb.WalletCertificate.decode(certPayloadRes.value);
  } catch {
    return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Invalid WalletCertificate protobuf" };
  }

  if (
    !cert.wallet_id ||
    cert.wallet_id.length !== WALLET_ID_BYTES ||
    !cert.client_pubkey ||
    cert.client_pubkey.length !== RAW_PUBKEY_BYTES
  ) {
    return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Invalid WalletCertificate field lengths" };
  }

  const certValidUntilSec = Number(cert.valid_until_sec);
  if (nowSec !== undefined && certValidUntilSec <= nowSec) {
    return { ok: false, error: ErrorCode.EXPIRED_CERTIFICATE, detail: "WalletCertificate expired" };
  }

  if (
    !receiptEnvelope.signer_pubkey ||
    receiptEnvelope.signer_pubkey.length !== RAW_PUBKEY_BYTES ||
    !bytesEqual(receiptEnvelope.signer_pubkey, cert.client_pubkey)
  ) {
    return {
      ok: false,
      error: ErrorCode.INVALID_SIGNATURE,
      detail: "Receipt signer_pubkey does not match wallet_cert.client_pubkey",
    };
  }

  let clientPubKey: CryptoKey;
  try {
    clientPubKey = await importRawPubKey(cert.client_pubkey);
  } catch {
    return { ok: false, error: ErrorCode.INVALID_SIGNATURE, detail: "Invalid client_pubkey in WalletCertificate" };
  }

  const verifiedReceiptPayload = await verifyAndOpenEnvelope(
    receiptEnvelope,
    PayloadType.PAYLOAD_PAYMENT_RECEIPT,
    trust,
    { clientPubKey },
  );
  if (!verifiedReceiptPayload.ok) {
    return verifiedReceiptPayload;
  }

  if (
    !receipt.merchant_nonce ||
    receipt.merchant_nonce.length !== MERCHANT_NONCE_BYTES ||
    !receipt.prev_tx_hash ||
    receipt.prev_tx_hash.length !== SHORT_HASH_BYTES ||
    receipt.tx_seq < 1
  ) {
    return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Invalid PaymentReceipt fields" };
  }

  let rxNullifierHex: string | undefined;
  let drugLabel: string | undefined;
  if (receipt.prescription_cert) {
    const rxPayloadRes = await verifyAndOpenEnvelope(
      receipt.prescription_cert,
      PayloadType.PAYLOAD_RX_CERT,
      trust,
    );
    if (!rxPayloadRes.ok) {
      return rxPayloadRes;
    }

    let rx: ReturnType<typeof pb.PrescriptionCertificate.decode>;
    try {
      rx = pb.PrescriptionCertificate.decode(rxPayloadRes.value);
    } catch {
      return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Invalid PrescriptionCertificate protobuf" };
    }

    if (!rx.prescription_id || !rx.salt || rx.salt.length !== RX_SALT_BYTES) {
      return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Invalid PrescriptionCertificate fields" };
    }

    if (nowSec !== undefined && Number(rx.valid_until_sec) <= nowSec) {
      return { ok: false, error: ErrorCode.EXPIRED_CERTIFICATE, detail: "PrescriptionCertificate expired" };
    }

    rxNullifierHex = toHex(await computeRxNullifier(rx.prescription_id, rx.salt));
    drugLabel = rx.drug_label;
  }

  const walletId = toHex(cert.wallet_id);
  const walletIdShortHex = toHex(await computeWalletIdShort(cert.wallet_id));
  const txHashHex = toHex(await computeTxHash(verifiedReceiptPayload.value));

  return {
    ok: true,
    value: {
      walletId,
      walletIdShortHex,
      merchantId: receipt.merchant_id,
      merchantNonceHex: toHex(receipt.merchant_nonce),
      amountGrosze: receipt.amount_grosze,
      cumulativeSpentGrosze: receipt.cumulative_spent_grosze,
      category: receipt.category,
      txSeq: receipt.tx_seq,
      prevTxHashHex: toHex(receipt.prev_tx_hash),
      txHashHex,
      merchantTimestampSec: Number(receipt.merchant_timestamp_sec),
      certValidUntilSec,
      maxTotalGrosze: cert.max_total_grosze,
      maxTxGrosze: cert.max_tx_grosze,
      rxNullifierHex,
      drugLabel,
    },
  };
}

/** Zamienia flowCounts terminala na krawędzie DistrictFlowEdge. */
export function flowCountsToEdges(flowCounts: TerminalState["flowCounts"]): DistrictFlowEdge[] {
  const edges: DistrictFlowEdge[] = [];
  for (const [key, count] of Object.entries(flowCounts)) {
    if (!count || count <= 0) continue;
    const [fromStr, toStr] = key.split("->");
    const fromDistrict = Number(fromStr);
    const toDistrict = Number(toStr);
    if (!Number.isInteger(fromDistrict) || !Number.isInteger(toDistrict)) continue;
    edges.push({
      from_district: fromDistrict,
      to_district: toDistrict,
      crossing_count: count,
    });
  }
  return edges;
}

/**
 * Buduje binarne body POST /api/sync: SignedEnvelope(PAYLOAD_SYNC_UPLOAD) podpisany kluczem terminala.
 * `rejectedTxHashesHex`: tx_hash paragonów odrzuconych offline (status FORK_REJECTED w rejestrze) —
 * Centrala zapisuje je do audytu i wykrywania konfliktów, ale nie wypłaca za nie sklepowi.
 */
export async function buildSyncUpload(
  merchant: MerchantContext,
  receiptEnvelopesB64Url: readonly string[],
  flows: readonly DistrictFlowEdge[],
  rejectedTxHashesHex: readonly string[] = [],
): Promise<Uint8Array> {
  const receipts = receiptEnvelopesB64Url.map(envelopeFromB64Url);
  const payloadBytes = pb.SyncUpload.encode({
    merchant_id: merchant.merchantId,
    district_id: merchant.districtId,
    receipts,
    flows: [...flows],
    rejected_tx_hashes: rejectedTxHashesHex.map(fromHex),
  }).finish();

  const env = await createSignedEnvelope(
    PayloadType.PAYLOAD_SYNC_UPLOAD,
    merchant.merchantId,
    null,
    payloadBytes,
    merchant.privateKey,
  );
  return encodeEnvelope(env);
}

/** Weryfikuje podpis terminala na body POST /api/sync i zwraca rozpakowany SyncUpload (dla Centrali). */
export async function openSyncUpload(
  body: Uint8Array,
  trust: TrustAnchors,
): Promise<
  Result<{
    merchantId: number;
    districtId: number;
    receipts: SignedEnvelope[];
    flows: DistrictFlowEdge[];
    /** tx_hash (hex) paragonów odrzuconych offline przez terminal — audyt bez wypłaty. */
    rejectedTxHashesHex: string[];
  }>
> {
  let env: SignedEnvelope;
  try {
    env = decodeEnvelope(body);
  } catch {
    return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Invalid SyncUpload envelope" };
  }

  const openRes = await verifyAndOpenEnvelope(env, PayloadType.PAYLOAD_SYNC_UPLOAD, trust);
  if (!openRes.ok) {
    return openRes;
  }

  let upload: ReturnType<typeof pb.SyncUpload.decode>;
  try {
    upload = pb.SyncUpload.decode(openRes.value);
  } catch {
    return { ok: false, error: ErrorCode.MALFORMED_FRAME, detail: "Invalid SyncUpload protobuf" };
  }

  if (upload.merchant_id !== env.signer_id) {
    return {
      ok: false,
      error: ErrorCode.INVALID_SIGNATURE,
      detail: "SyncUpload merchant_id does not match envelope signer_id",
    };
  }

  return {
    ok: true,
    value: {
      merchantId: upload.merchant_id,
      districtId: upload.district_id,
      receipts: upload.receipts ?? [],
      flows: upload.flows ?? [],
      rejectedTxHashesHex: (upload.rejected_tx_hashes ?? []).map((h) => toHex(h)),
    },
  };
}
