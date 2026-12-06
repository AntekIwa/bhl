// Wymiana 2 kodów QR — Tożsamości terminala i klienta oraz stan początkowy.
// Przegląd protokołu: ../handshake.ts.

import { GENESIS_TX_HASH_HEX, RAW_PUBKEY_BYTES, RX_SALT_BYTES, WALLET_ID_BYTES } from "../constants.js";
import { emptyCrdtJson } from "../crdt.js";
import { computeWalletIdShort, verifyAndOpenEnvelope } from "../crypto.js";
import type { TrustAnchors } from "../crypto.js";
import { PayloadType, bytesEqual, envelopeFromB64Url, pb, toBase64Url, toHex } from "../proto.js";
import type { SignedEnvelope } from "../proto.js";
import { ErrorCode } from "../types.js";
import type { ClientWalletState, IssueCertResponse, Result, StoredPrescription, TerminalState } from "../types.js";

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
