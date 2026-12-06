// Wymiana 2 kodów QR — Krok 2 — Klient: odczyt żądania, potwierdzenie i podpis paragonu (QR #2).
// Przegląd protokołu: ../handshake.ts.

import { MERCHANT_NONCE_BYTES, QR_FRAME_MAX_RAW_BYTES, QR_PREFIX } from "../constants.js";
import { computeTxHash, createSignedEnvelope, verifyAndOpenEnvelope } from "../crypto.js";
import type { TrustAnchors } from "../crypto.js";
import {
  PayloadType,
  ProductCategory,
  decodeQrFrame,
  encodeQrFrame,
  envelopeFromB64Url,
  envelopeToB64Url,
  fromBase64Url,
  fromHex,
  pb,
  qrFrameRawSize,
  toHex,
} from "../proto.js";
import type { QrFrame, SignedEnvelope } from "../proto.js";
import { ErrorCode } from "../types.js";
import type { ClientPaymentPrompt, ClientWalletState, Result } from "../types.js";
import { ClientContext } from "./state.js";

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
      ? wallet.prescriptions.map((p) => (p.prescriptionId === opts.prescriptionId ? { ...p, dispensed: true } : p))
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
