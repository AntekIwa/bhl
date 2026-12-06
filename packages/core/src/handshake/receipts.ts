// Wymiana 2 kodów QR — Centrala: otwieranie paragonów i paczki synchronizacji terminala.
// Przegląd protokołu: ../handshake.ts.

import {
  MERCHANT_NONCE_BYTES,
  RAW_PUBKEY_BYTES,
  RX_SALT_BYTES,
  SHORT_HASH_BYTES,
  WALLET_ID_BYTES,
} from "../constants.js";
import {
  computeRxNullifier,
  computeTxHash,
  computeWalletIdShort,
  createSignedEnvelope,
  importRawPubKey,
  verifyAndOpenEnvelope,
} from "../crypto.js";
import type { TrustAnchors } from "../crypto.js";
import {
  PayloadType,
  bytesEqual,
  decodeEnvelope,
  encodeEnvelope,
  envelopeFromB64Url,
  fromHex,
  pb,
  toHex,
} from "../proto.js";
import type { DistrictFlowEdge, SignedEnvelope } from "../proto.js";
import { ErrorCode } from "../types.js";
import type { OpenedReceipt, Result, TerminalState } from "../types.js";
import { MerchantContext } from "./state.js";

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
    const rxPayloadRes = await verifyAndOpenEnvelope(receipt.prescription_cert, PayloadType.PAYLOAD_RX_CERT, trust);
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
