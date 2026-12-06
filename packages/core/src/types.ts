// Zamrożone kontrakty DTO i stanów (Etap 0). Implementują je wszystkie 3 strumienie.
// Źródło: docs/designs/mtarcza-offline-payments.md — „Zamrożone kontrakty DTO i stanów”.
//
// Konwencje:
// - Wszystkie stany trwałe (IndexedDB / JSON) trzymają bajty jako hex (krótkie hashe 8 B)
//   albo Base64url (koperty, klucze), nigdy jako Uint8Array — dzięki temu są JSON-serializowalne.
// - Kwoty zawsze w groszach (integer).
// - Czas: `...Sec` = sekundy Unix, `...Ms` = milisekundy (Date.now()).

import type { ProductCategory } from "./proto.js";

export type MerchantType = "GROCERY" | "PHARMACY" | "BAKERY" | "WATER_POINT";

export enum ErrorCode {
  INVALID_SIGNATURE = "INVALID_SIGNATURE",
  EXPIRED_CERTIFICATE = "EXPIRED_CERTIFICATE",
  MERCHANT_UNKNOWN = "MERCHANT_UNKNOWN",
  NONCE_MISMATCH = "NONCE_MISMATCH",
  TX_LIMIT_EXCEEDED = "TX_LIMIT_EXCEEDED",
  WALLET_LIMIT_EXCEEDED = "WALLET_LIMIT_EXCEEDED",
  FORK_DETECTED = "FORK_DETECTED",
  RX_ALREADY_DISPENSED = "RX_ALREADY_DISPENSED",
  ACTIVE_LEASE_CONFLICT = "ACTIVE_LEASE_CONFLICT",
  /** Centrala: przekroczony limit zmian telefonu (zbyt wiele urządzeń z wciąż ważnym certyfikatem). */
  HANDOVER_LIMIT_EXCEEDED = "HANDOVER_LIMIT_EXCEEDED",
  /** Rozszerzenie Etapu 0: tekst QR nie jest poprawną ramką `MT1:` / Protobuf nie dekoduje się / zły typ koperty. */
  MALFORMED_FRAME = "MALFORMED_FRAME",
}

/** Wynik operacji, która może się nie powieść z kodem protokołu (zamiast wyjątków). */
export type Result<T> =
  | { ok: true; value: T }
  | { ok: false; error: ErrorCode; detail?: string };

// ---------------------------------------------------------------------------
// HTTP DTO (Centrala)
// ---------------------------------------------------------------------------

export interface MerchantDirectoryEntry {
  merchantId: number;
  name: string;
  merchantType: MerchantType;
  districtId: number;
  districtName: string;
  pubkeyB64Url: string; // 65 B raw P-256 w Base64url
}

// 1. POST /api/certificates/issue
export interface IssueCertRequest {
  peselHash: string;
  clientPubkeyB64Url: string; // 65 B raw P-256
  tier?: 1 | 2;
}
export interface IssueCertResponse {
  walletId: string; // UUID hex (32 znaki)
  walletCertEnvelopeB64Url: string;
  validUntilSec: number;
  prescriptionsB64Url: string[]; // Podpisane przez CA SignedEnvelope(PAYLOAD_RX_CERT) dla profilu demo
}

// 2. POST /api/certificates/revoke (reset dzierżawy / handover demo)
export interface RevokeCertRequest {
  peselHash: string;
  walletId: string;
}
export interface RevokeCertResponse {
  revoked: boolean;
  revokedAtSec: number;
}

// 3. GET /api/merchants/directory (JSON)
export interface MerchantDirectoryResponse {
  caPubkeyB64Url: string;
  merchants: MerchantDirectoryEntry[];
}

// 3a. POST /api/merchants/enroll: aktywacja terminala jednorazowym kodem ze sztabu.
// Terminal wysyła klucz publiczny pary wygenerowanej na urządzeniu (klucz prywatny nie opuszcza telefonu).
export interface EnrollMerchantRequest {
  merchantId: number;
  activationCode: string;
  pubkeyB64Url: string; // 65 B raw P-256
}
export interface EnrollMerchantResponse {
  merchant: MerchantDirectoryEntry;
  enrolledAtSec: number;
}

// 3b. Sztab (Authorization: Bearer): POST /api/admin/merchants/:id/activation-code, GET /api/admin/merchants
export interface ActivationCodeResponse {
  merchantId: number;
  activationCode: string; // format XXXX-XXXX
  expiresAtSec: number;
}
export interface AdminMerchantStatus {
  merchantId: number;
  name: string;
  districtName: string;
  merchantType: MerchantType;
  /** null = terminal jeszcze nieaktywowany. */
  enrolledAtSec: number | null;
  /** Ważny, niewykorzystany kod aktywacyjny (sam kod nie jest zwracany ponownie). */
  activationCodeExpiresAtSec: number | null;
}
export interface AdminMerchantsResponse {
  merchants: AdminMerchantStatus[];
}

export interface BatchActivationCodesRequest {
  merchantIds?: number[];
  /** Domyślnie true: generuj tylko dla punktów, które nie mają jeszcze aktywnego klucza. */
  onlyUnenrolled?: boolean;
}
export interface BatchActivationCodesResponse {
  codes: ActivationCodeResponse[];
}

export interface DemoResetRequest {
  /** Domyślnie false: zachowuje aktywowane klucze terminali między próbami demo. */
  resetMerchants?: boolean;
}
export interface DemoResetResponse {
  ok: true;
  resetMerchants: boolean;
  resetAtSec: number;
}

// 4. POST /api/sync (body: raw bytes SignedEnvelope(PAYLOAD_SYNC_UPLOAD))
export interface SyncResponse {
  acceptedReceipts: number;
  duplicateIgnored: number;
  invalidRejected: number;
  newForksDetected: number;
  newRxClonesDetected: number;
}

// 5. GET /api/dashboard/telemetry
export interface TelemetryDashboardResponse {
  settlements: Array<{
    merchantId: number;
    merchantName: string;
    districtName: string;
    /** Paragony przyjęte offline przez sklep (wypłacane). */
    txCount: number;
    totalGrosze: number;
    /** Część `totalGrosze` z paragonów w konflikcie (podwójne wydanie): pokrywa fundusz gwarancyjny, windykacja od oszusta. */
    fundGuaranteedGrosze: number;
    /** Paragony odrzucone offline przez terminal (FORK / klon e-Recepty) — tylko audyt, bez wypłaty. */
    rejectedTxCount: number;
  }>;
  detectedForks: Array<{
    id: number;
    walletId: string;
    /** Kwota spornego (późniejszego) paragonu B. */
    amountGrosze: number;
    displayName: string;
    bankAccountId: string;
    conflictingSeq: number;
    merchantA: string;
    merchantB: string;
    receiptAB64Url: string;
    receiptBB64Url: string;
  }>;
  rxClones: Array<{
    rxNullifierHex: string;
    merchantA: string;
    merchantB: string;
  }>;
  districtConsumption: Array<{
    districtId: number;
    districtName: string;
    category: number;
    txCount: number;
    totalGrosze: number;
  }>;
  districtFlows: Array<{
    fromDistrict: string;
    toDistrict: string;
    crossingCount: number;
  }>;
}

// ---------------------------------------------------------------------------
// Stan Klienta (IndexedDB `client_wallet`, klucz "active")
// ---------------------------------------------------------------------------

/** e-Recepta zapisana lokalnie w telefonie pacjenta (rozpakowana do wyświetlenia + oryginalna koperta CA). */
export interface StoredPrescription {
  envelopeB64Url: string; // SignedEnvelope(PAYLOAD_RX_CERT) podpisany przez CA — wysyłany w QR #2
  prescriptionId: string;
  drugLabel: string;
  validUntilSec: number;
  /** Lokalny znacznik UI (uczciwy klient nie próbuje ponownie). Nie jest zabezpieczeniem — tym jest rx_nullifier. */
  dispensed: boolean;
}

/**
 * Podpisany, ale jeszcze nie potwierdzony paragon (slot idempotentnego retry).
 * „Pokaż kod ponownie” wyświetla dokładnie `qrText` (100% identyczny QR #2).
 */
export interface PendingClientTx {
  merchantId: number;
  merchantName: string;
  merchantNonceHex: string;
  amountGrosze: number;
  category: ProductCategory;
  /** ID e-Recepty użytej w tej oczekującej transakcji (przywracane przy anulowaniu). */
  prescriptionId?: string;
  txSeq: number;
  txHashHex: string;
  /** Pełny tekst QR #2 (`MT1:` + Base64url(QrFrame(receipt, old_gossip))). */
  qrText: string;
  /** Gossip z QR #1 bieżącego sklepu — staje się `carriedGossipB64Url` dla następnego sklepu. */
  nextCarriedGossipB64Url: string | null;
  createdAtMs: number;
}

/**
 * Stan portfela klienta. Klucz prywatny (CryptoKey, extractable: false) jest przechowywany OSOBNO
 * w IndexedDB (structured clone) i nigdy nie trafia do tego obiektu ani do snapshotu rollbacku.
 *
 * Semantyka (Technical Plan §3):
 * - Podpisanie QR #2 od razu zwiększa `txSeq`, `cumulativeSpentGrosze`, ustawia `prevTxHashHex`
 *   i podmienia `carriedGossipB64Url` na gossip bieżącego sklepu.
 * - „Anuluj” (kasjer wystawił nowe QR #1): `txSeq` zostaje spalony (nie cofa się),
 *   a `cumulativeSpentGrosze` wraca o kwotę anulowanej transakcji.
 */
export interface ClientWalletState {
  profileId: string; // np. "senior" | "honest" | "fraud" (seed demo)
  walletId: string; // hex 16 B
  walletIdShortHex: string; // hex 8 B = SHA256(wallet_id)[0..8]
  walletCertEnvelopeB64Url: string;
  clientPubkeyB64Url: string; // 65 B raw
  tier: 1 | 2;
  maxTotalGrosze: number;
  maxTxGrosze: number;
  validUntilSec: number;
  /** Ostatnio użyty (podpisany) numer sekwencyjny; 0 = brak transakcji. */
  txSeq: number;
  /** tx_hash ostatniego podpisanego paragonu (GENESIS_TX_HASH_HEX dla pierwszej tx). */
  prevTxHashHex: string;
  cumulativeSpentGrosze: number;
  pendingTx: PendingClientTx | null;
  prescriptions: StoredPrescription[];
  /** Gossip z poprzedniego sklepu, wysyłany w QR #2 do bieżącego sklepu (SignedEnvelope(GOSSIP_BATCH)). */
  carriedGossipB64Url: string | null;
}

/** Snapshot do demonstracji ataku Rollback (CUJ 2, CUJ 3). Nie zawiera CryptoKey. */
export interface ClientRollbackSnapshot {
  takenAtMs: number;
  state: ClientWalletState;
}

// ---------------------------------------------------------------------------
// Stan Terminala (IndexedDB `terminal_states`, partycjonowany po merchantId)
// ---------------------------------------------------------------------------

/** Rekord WalletStateRecord w pamięci terminala (+ lokalny `receivedAtMs`, 0 bajtów na drucie). */
export interface CrdtWalletEntry {
  walletIdShortHex: string;
  maxTxSeq: number;
  totalSpent: number;
  flags: number;
  hopCount: number;
  lastTxHashHex: string;
  receivedAtMs: number;
}

/** Rekord RxNullifierRecord (G-Set) w pamięci terminala. */
export interface CrdtRxEntry {
  rxNullifierHex: string;
  hopCount: number;
  receivedAtMs: number;
}

/** JSON-serializowalny stan CrdtGossipStore (toJSON / fromJSON). */
export interface CrdtStoreJson {
  version: 1;
  wallets: CrdtWalletEntry[];
  rxNullifiers: CrdtRxEntry[];
}

/** Wystawione QR #1 oczekujące na QR #2 (merchant_nonce jest jednorazowy). */
export interface PendingMerchantRequest {
  merchantNonceHex: string;
  amountGrosze: number;
  category: ProductCategory;
  merchantTimestampSec: number;
  /** Pełny tekst QR #1 (do ponownego wyświetlenia bez generowania nowego nonce). */
  qrText: string;
  createdAtMs: number;
}

/** Klucz licznika przepływów: `${fromDistrict}->${toDistrict}`. */
export type FlowKey = `${number}->${number}`;

export interface TerminalState {
  merchantId: number;
  districtId: number;
  crdt: CrdtStoreJson;
  /** 1-skokowe przejścia klientów między dzielnicami (anonimowe, bez wallet_id). */
  flowCounts: Record<FlowKey, number>;
  pendingRequest: PendingMerchantRequest | null;
}

export type SettlementStatus = "ACCEPTED" | "FORK_REJECTED";

/** Wpis pełnego rejestru rozliczeniowego sklepu (IndexedDB `terminal_settlement_log`, bez ewikcji). */
export interface SettlementLogEntry {
  id?: number; // autoincrement IndexedDB
  merchantId: number;
  txHashHex: string;
  receiptEnvelopeB64Url: string;
  status: SettlementStatus;
  errorCode?: ErrorCode;
  amountGrosze: number;
  category: ProductCategory;
  createdAtMs: number;
  synced: boolean;
}

// ---------------------------------------------------------------------------
// Wyniki silnika CRDT i handshake
// ---------------------------------------------------------------------------

export interface MergeResult {
  walletRecordsMerged: number;
  rxRecordsAdded: number;
  /** Rekordy odrzucone, bo nextHop > LOCAL_MAX_HOPS. */
  droppedByHopLimit: number;
  /** Portfele, które w wyniku scalenia dostały nowo ustawioną flagę FLAG_FORK_DETECTED. */
  newForkFlags: number;
}

/** Wynik sprawdzenia płatności przez CRDT (Krok 3, punkty 7–8). */
export type LocalTxCheck =
  | { ok: true }
  | { ok: false; error: ErrorCode.FORK_DETECTED | ErrorCode.WALLET_LIMIT_EXCEEDED | ErrorCode.RX_ALREADY_DISPENSED };

/** Dane z zweryfikowanego QR #1 do pokazania na ekranie potwierdzenia klienta. */
export interface ClientPaymentPrompt {
  merchantId: number;
  merchantName: string;
  merchantType: MerchantType;
  districtName: string;
  amountGrosze: number;
  category: ProductCategory;
  merchantNonceHex: string;
  merchantTimestampSec: number;
  /** Zweryfikowany podpis terminala: gossip bieżącego sklepu (null jeśli brak/niepoprawny). */
  gossipB64Url: string | null;
  /** Rozmiary do wyświetlenia w UI (np. „QrFrame: 438 B | Gossip: 12 wpisów”). */
  frameRawBytes: number;
  gossipRecordCount: number;
}

/** Wynik Kroku 3 terminala. W obu przypadkach `nextState` należy zapisać do IndexedDB. */
export type CommitResult =
  | {
      ok: true;
      nextState: TerminalState;
      logEntry: SettlementLogEntry;
      walletIdShortHex: string;
      amountGrosze: number;
      category: ProductCategory;
      /** Tylko apteka przy e-Recepcie: etykieta leku do wydania (nigdy nie trafia do Gossipu). */
      drugLabel?: string;
      gossipMerge: MergeResult | null;
    }
  | {
      ok: false;
      error: ErrorCode;
      detail?: string;
      nextState: TerminalState;
      /** Obecny przy FORK_DETECTED / RX_ALREADY_DISPENSED: odrzucony paragon zapisany do audytu. */
      logEntry?: SettlementLogEntry;
    };

/** Zweryfikowany i rozpakowany paragon (wspólne dla terminala i Centrali). */
export interface OpenedReceipt {
  walletId: string; // hex 16 B
  walletIdShortHex: string;
  merchantId: number;
  merchantNonceHex: string;
  amountGrosze: number;
  cumulativeSpentGrosze: number;
  category: ProductCategory;
  txSeq: number;
  prevTxHashHex: string;
  txHashHex: string;
  merchantTimestampSec: number;
  certValidUntilSec: number;
  maxTotalGrosze: number;
  maxTxGrosze: number;
  /** Obecne przy e-Recepcie (po weryfikacji podpisu CA). */
  rxNullifierHex?: string;
  drugLabel?: string;
}
