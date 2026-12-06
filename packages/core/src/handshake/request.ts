// Wymiana 2 kodów QR — Krok 1 — Terminal: żądanie płatności (QR #1).
// Przegląd protokołu: ../handshake.ts.

import { GOSSIP_PAYLOAD_MAX_BYTES, MERCHANT_NONCE_BYTES } from "../constants.js";
import { CrdtGossipStore } from "../crdt.js";
import { createSignedEnvelope, randomBytes } from "../crypto.js";
import { PayloadType, ProductCategory, encodeQrFrame, pb, qrFrameRawSize, toHex } from "../proto.js";
import type { QrFrame } from "../proto.js";
import type { PendingMerchantRequest, TerminalState } from "../types.js";
import { MerchantContext } from "./state.js";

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
