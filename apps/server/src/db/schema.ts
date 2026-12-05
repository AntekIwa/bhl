// Schemat bazy Centrali (moduł 17) — wbudowany node:sqlite (DatabaseSync), zero natywnych zależności.
import { DatabaseSync } from "node:sqlite";

/** Status paragonu po rozliczeniu w Centrali. */
export type SettledStatus =
  /** Sklep przyjął paragon offline — wypłata z funduszu gwarancyjnego (także przy podwójnym wydaniu). */
  | "SETTLED"
  /** Terminal odrzucił paragon offline (FORK_DETECTED / RX_ALREADY_DISPENSED) — tylko audyt, bez wypłaty. */
  | "REJECTED_OFFLINE";

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS system_keys (
  key_name TEXT PRIMARY KEY,
  jwk_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS citizens (
  pesel_hash TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  bank_account_id TEXT NOT NULL,
  tier INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS active_leases (
  wallet_id TEXT PRIMARY KEY,
  wallet_id_short TEXT NOT NULL,
  pesel_hash TEXT NOT NULL,
  device_pubkey_b64 TEXT NOT NULL,
  valid_until_sec INTEGER NOT NULL,
  revoked_at_sec INTEGER
);
-- Jeden aktywny (nieunieważniony) certyfikat na PESEL. Unieważnione wiersze zostają na zawsze:
-- mapowanie wallet_id -> PESEL / konto bankowe dla paragonów zsynchronizowanych z opóźnieniem.
CREATE UNIQUE INDEX IF NOT EXISTS idx_active_lease ON active_leases(pesel_hash) WHERE revoked_at_sec IS NULL;

CREATE TABLE IF NOT EXISTS settled_transactions (
  tx_hash TEXT PRIMARY KEY,
  wallet_id TEXT NOT NULL,
  merchant_id INTEGER NOT NULL,
  district_id INTEGER NOT NULL,
  amount_grosze INTEGER NOT NULL,
  cumulative_spent_grosze INTEGER NOT NULL,
  category INTEGER NOT NULL,
  tx_seq INTEGER NOT NULL,
  prev_tx_hash TEXT NOT NULL,
  rx_nullifier TEXT,
  status TEXT NOT NULL,
  raw_envelope_b64url TEXT NOT NULL,
  merchant_timestamp_sec INTEGER NOT NULL,
  synced_at_sec INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tx_wallet_seq ON settled_transactions(wallet_id, tx_seq);
CREATE INDEX IF NOT EXISTS idx_tx_rx ON settled_transactions(rx_nullifier) WHERE rx_nullifier IS NOT NULL;

CREATE TABLE IF NOT EXISTS detected_forks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wallet_id TEXT NOT NULL,
  pesel_hash TEXT,
  conflicting_seq INTEGER NOT NULL,
  merchant_a INTEGER NOT NULL,
  merchant_b INTEGER NOT NULL,
  receipt_a_b64url TEXT NOT NULL,
  receipt_b_b64url TEXT NOT NULL,
  detected_at_sec INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS detected_rx_clones (
  rx_nullifier TEXT PRIMARY KEY,
  merchant_a INTEGER NOT NULL,
  merchant_b INTEGER NOT NULL,
  detected_at_sec INTEGER NOT NULL
);

-- Idempotencja POST /api/sync: SHA-256 całego body. Ponowienie tych samych bajtów (retry po zerwanej
-- odpowiedzi) nie dolicza drugi raz przepływów dzielnic (paragony i tak deduplikuje tx_hash).
CREATE TABLE IF NOT EXISTS sync_uploads (
  upload_hash TEXT PRIMARY KEY,
  merchant_id INTEGER NOT NULL,
  received_at_sec INTEGER NOT NULL
);

-- Klucz publiczny terminala zarejestrowany przy aktywacji (jeden aktywny klucz na punkt).
-- Ponowna aktywacja punktu podmienia klucz: poprzedni telefon traci prawo podpisu i rozliczenia.
CREATE TABLE IF NOT EXISTS merchant_keys (
  merchant_id INTEGER PRIMARY KEY,
  pubkey_b64url TEXT NOT NULL,
  enrolled_at_sec INTEGER NOT NULL
);

-- Jednorazowy kod aktywacyjny wydany przez sztab (przechowywany wyłącznie jako SHA-256).
CREATE TABLE IF NOT EXISTS merchant_activation_codes (
  merchant_id INTEGER PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at_sec INTEGER NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS district_flows (
  from_district INTEGER NOT NULL,
  to_district INTEGER NOT NULL,
  crossing_count INTEGER NOT NULL,
  PRIMARY KEY (from_district, to_district)
);
`;

/** Otwiera (lub tworzy) bazę i zakłada schemat. `:memory:` w testach. */
export function openDatabase(path: string): DatabaseSync {
  const db = new DatabaseSync(path);
  if (path !== ":memory:") db.exec("PRAGMA journal_mode = WAL;");
  db.exec(SCHEMA_SQL);
  return db;
}

/** Synchroniczna transakcja (node:sqlite nie ma helpera). */
export function inTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
