// Maszyna stanów wymiany 2 kodów QR (3 kroki) + paragony dla Centrali.
// Etap 0: ZAMROŻONE SYGNATURY + zaślepki. Implementuje Strumień 1 (feat/core-crypto), moduł 10.
//
//   Krok 1 (Terminal): merchantCreateRequest       -> QR #1 = QrFrame(PaymentRequest, gossip terminala)
//   Krok 2 (Klient):   clientParseRequest           -> ekran potwierdzenia (sklep + kwota)
//                      clientProcessRequestAndSign  -> QR #2 = QrFrame(PaymentReceipt, carried_gossip)
//   Krok 3 (Terminal): merchantVerifyAndCommit      -> ZIELONY / CZERWONY ekran
//
// Funkcje są czyste względem stanu: przyjmują stan, zwracają nowy stan do zapisania w IndexedDB.
// Czas jest zawsze przekazywany jawnie (nowSec / nowMs) — testowalność i zegar terminala.

import type { TrustAnchors } from "./crypto.js";
import type { DistrictFlowEdge, ProductCategory, SignedEnvelope } from "./proto.js";
import type {
  ClientPaymentPrompt,
  ClientWalletState,
  CommitResult,
  IssueCertResponse,
  OpenedReceipt,
  PendingMerchantRequest,
  Result,
  TerminalState,
} from "./types.js";
import { notImplemented } from "./stub.js";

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
export function createTerminalState(_merchantId: number, _districtId: number): TerminalState {
  return notImplemented("handshake.createTerminalState");
}

/**
 * Buduje stan portfela z odpowiedzi POST /api/certificates/issue: weryfikuje podpis CA na certyfikacie
 * i receptach, sprawdza zgodność client_pubkey z kluczem urządzenia. txSeq = 0, prevTxHash = genesis.
 */
export async function createClientWalletState(
  _profileId: string,
  _issued: IssueCertResponse,
  _client: ClientContext,
  _trust: TrustAnchors,
): Promise<Result<ClientWalletState>> {
  return notImplemented("handshake.createClientWalletState");
}

// ---------------------------------------------------------------------------
// Krok 1 — Terminal
// ---------------------------------------------------------------------------

/**
 * Losuje 8 B merchant_nonce, podpisuje PaymentRequest i GossipBatch (buildOutboundBatch),
 * zwraca tekst QR #1 i nowy stan z `pendingRequest` (poprzednie żądanie traci ważność).
 */
export async function merchantCreateRequest(
  _merchant: MerchantContext,
  _state: TerminalState,
  _input: { amountGrosze: number; category: ProductCategory },
  _nowSec: number,
  _nowMs: number,
): Promise<{ qrText: string; frameRawBytes: number; gossipRecordCount: number; nextState: TerminalState; pending: PendingMerchantRequest }> {
  return notImplemented("handshake.merchantCreateRequest");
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
  _wallet: ClientWalletState,
  _qrText: string,
  _trust: TrustAnchors,
  _nowSec: number,
): Promise<Result<ClientPaymentPrompt>> {
  return notImplemented("handshake.clientParseRequest");
}

/**
 * Po kliknięciu „Zatwierdź”: podpisuje PaymentReceipt (tx_seq + 1, cumulative + amount, prev_tx_hash,
 * opcjonalnie prescription_cert dla `prescriptionId`), buduje QR #2 = QrFrame(receipt, carriedGossip)
 * i zwraca nowy stan z `pendingTx` (carriedGossip zostaje podmieniony na gossip z promptu).
 * Jeśli istnieje `pendingTx` dla tego samego merchant_nonce — zwraca jego identyczny `qrText` (idempotencja).
 */
export async function clientProcessRequestAndSign(
  _wallet: ClientWalletState,
  _prompt: ClientPaymentPrompt,
  _client: ClientContext,
  _opts: { prescriptionId?: string },
  _nowMs: number,
): Promise<{ qrText: string; frameRawBytes: number; nextWallet: ClientWalletState }> {
  return notImplemented("handshake.clientProcessRequestAndSign");
}

/**
 * „Anuluj (wycofaj numer tx)”: czyści `pendingTx`, cofa cumulativeSpent o kwotę anulowanej tx,
 * ale NIE cofa txSeq (spalony numer — terminale akceptują skoki tx_seq > known_max_tx_seq).
 */
export function clientCancelPending(_wallet: ClientWalletState): ClientWalletState {
  return notImplemented("handshake.clientCancelPending");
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
  _merchant: MerchantContext,
  _state: TerminalState,
  _qrText: string,
  _trust: TrustAnchors,
  _nowSec: number,
  _nowMs: number,
): Promise<CommitResult> {
  return notImplemented("handshake.merchantVerifyAndCommit");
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
  _receiptEnvelope: SignedEnvelope,
  _trust: TrustAnchors,
  _nowSec?: number,
): Promise<Result<OpenedReceipt>> {
  return notImplemented("handshake.openPaymentReceipt");
}

/** Zamienia flowCounts terminala na krawędzie DistrictFlowEdge. */
export function flowCountsToEdges(_flowCounts: TerminalState["flowCounts"]): DistrictFlowEdge[] {
  return notImplemented("handshake.flowCountsToEdges");
}

/** Buduje binarne body POST /api/sync: SignedEnvelope(PAYLOAD_SYNC_UPLOAD) podpisany kluczem terminala. */
export async function buildSyncUpload(
  _merchant: MerchantContext,
  _receiptEnvelopesB64Url: readonly string[],
  _flows: readonly DistrictFlowEdge[],
): Promise<Uint8Array> {
  return notImplemented("handshake.buildSyncUpload");
}

/** Weryfikuje podpis terminala na body POST /api/sync i zwraca rozpakowany SyncUpload (dla Centrali). */
export async function openSyncUpload(
  _body: Uint8Array,
  _trust: TrustAnchors,
): Promise<Result<{ merchantId: number; districtId: number; receipts: SignedEnvelope[]; flows: DistrictFlowEdge[] }>> {
  return notImplemented("handshake.openSyncUpload");
}
