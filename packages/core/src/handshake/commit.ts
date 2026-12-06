// Wymiana 2 kodów QR — Krok 3 — Terminal: weryfikacja paragonu klienta i zapis (ZIELONY / CZERWONY ekran).
// Przegląd protokołu: ../handshake.ts.

import { CrdtGossipStore } from "../crdt.js";
import { verifyAndOpenEnvelope } from "../crypto.js";
import type { TrustAnchors } from "../crypto.js";
import { PayloadType, ProductCategory, decodeQrFrame, envelopeToB64Url, pb } from "../proto.js";
import type { QrFrame } from "../proto.js";
import { ErrorCode } from "../types.js";
import type { CommitResult, FlowKey, MergeResult, SettlementLogEntry, TerminalState } from "../types.js";
import { openPaymentReceipt } from "./receipts.js";
import { MerchantContext } from "./state.js";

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
