// Trwały zapis IndexedDB (moduł 12). Baza `mtarcza-db` v1.
//
// Object stores:
// - client_wallet            klucz = profileId (demo: kilka portfeli na jednym urządzeniu, np. Oszust + Uczciwy
//                            Klient na jednym laptopie). Klucz prywatny CryptoKey (extractable: false) trzymany
//                            przez structured clone — nigdy w snapshocie rollbacku.
// - terminal_states          keyPath = merchantId (stan każdego z 6 punktów demo jest odizolowany).
// - terminal_settlement_log  autoIncrement, indeks po merchantId — pełny rejestr rozliczeniowy, bez ewikcji.
// - merchant_directory       keyPath = merchantId — pre-loaded katalog kluczy publicznych terminali.

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import {
  DEMO_MERCHANT_DIRECTORY,
  type ClientRollbackSnapshot,
  type ClientWalletState,
  type MerchantDirectoryEntry,
  type SettlementLogEntry,
  type TerminalState,
} from "@mtarcza/core";

export interface ClientWalletRecord {
  profileId: string;
  /** Klucz prywatny urządzenia (ECDSA P-256, extractable: false). */
  privateKey: CryptoKey;
  /** 65 B raw klucza publicznego w Base64url. */
  publicKeyRawB64Url: string;
  /** null = brak certyfikatu (przed pobraniem online lub po zwrocie). */
  wallet: ClientWalletState | null;
  /** Demo ataku Rollback (CUJ 2 / CUJ 3). */
  rollbackSnapshot: ClientRollbackSnapshot | null;
}

interface MTarczaDB extends DBSchema {
  client_wallet: {
    key: string;
    value: ClientWalletRecord;
  };
  terminal_states: {
    key: number;
    value: TerminalState;
  };
  terminal_settlement_log: {
    key: number;
    value: SettlementLogEntry;
    indexes: { by_merchant: number };
  };
  merchant_directory: {
    key: number;
    value: MerchantDirectoryEntry;
  };
}

const DB_NAME = "mtarcza-db";
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<MTarczaDB>> | null = null;

export function getDb(): Promise<IDBPDatabase<MTarczaDB>> {
  dbPromise ??= openDB<MTarczaDB>(DB_NAME, DB_VERSION, {
    upgrade(db, _oldVersion, _newVersion, tx) {
      db.createObjectStore("client_wallet", { keyPath: "profileId" });
      db.createObjectStore("terminal_states", { keyPath: "merchantId" });
      const log = db.createObjectStore("terminal_settlement_log", { keyPath: "id", autoIncrement: true });
      log.createIndex("by_merchant", "merchantId");
      const dir = db.createObjectStore("merchant_directory", { keyPath: "merchantId" });
      // Pre-loaded katalog: dostępny offline od pierwszego uruchomienia.
      for (const entry of DEMO_MERCHANT_DIRECTORY) void dir.put({ ...entry });
      void tx.done;
    },
  });
  return dbPromise;
}

/** Prosi przeglądarkę o trwały storage (ochrona rejestru sklepu przed czyszczeniem). */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Klient
// ---------------------------------------------------------------------------

export async function loadClientRecord(profileId: string): Promise<ClientWalletRecord | undefined> {
  return (await getDb()).get("client_wallet", profileId);
}

export async function saveClientRecord(record: ClientWalletRecord): Promise<void> {
  await (await getDb()).put("client_wallet", record);
}

/** Zapisuje nowy stan portfela, nie dotykając klucza prywatnego ani snapshotu. */
export async function saveClientWallet(profileId: string, wallet: ClientWalletState | null): Promise<ClientWalletRecord> {
  const db = await getDb();
  const tx = db.transaction("client_wallet", "readwrite");
  const current = await tx.store.get(profileId);
  if (!current) throw new Error(`Brak rekordu portfela dla profilu ${profileId}`);
  const next: ClientWalletRecord = { ...current, wallet };
  await tx.store.put(next);
  await tx.done;
  return next;
}

export async function saveRollbackSnapshot(
  profileId: string,
  snapshot: ClientRollbackSnapshot | null,
): Promise<ClientWalletRecord> {
  const db = await getDb();
  const tx = db.transaction("client_wallet", "readwrite");
  const current = await tx.store.get(profileId);
  if (!current) throw new Error(`Brak rekordu portfela dla profilu ${profileId}`);
  const next: ClientWalletRecord = { ...current, rollbackSnapshot: snapshot };
  await tx.store.put(next);
  await tx.done;
  return next;
}

export async function deleteClientRecord(profileId: string): Promise<void> {
  await (await getDb()).delete("client_wallet", profileId);
}

// ---------------------------------------------------------------------------
// Terminal
// ---------------------------------------------------------------------------

export async function loadTerminalState(merchantId: number): Promise<TerminalState | undefined> {
  return (await getDb()).get("terminal_states", merchantId);
}

export async function saveTerminalState(state: TerminalState): Promise<void> {
  await (await getDb()).put("terminal_states", state);
}

/**
 * Atomowo zapisuje nowy stan terminala i (opcjonalnie) wpis rejestru rozliczeniowego —
 * żeby zużyty merchant_nonce, CRDT i paragon nigdy się nie rozjechały.
 */
export async function commitTerminalResult(
  state: TerminalState,
  logEntry?: SettlementLogEntry,
): Promise<SettlementLogEntry | undefined> {
  const db = await getDb();
  const tx = db.transaction(["terminal_states", "terminal_settlement_log"], "readwrite");
  await tx.objectStore("terminal_states").put(state);
  let saved: SettlementLogEntry | undefined;
  if (logEntry) {
    const { id: _id, ...withoutId } = logEntry;
    const id = await tx.objectStore("terminal_settlement_log").add(withoutId as SettlementLogEntry);
    saved = { ...withoutId, id };
  }
  await tx.done;
  return saved;
}

export async function listSettlements(merchantId: number): Promise<SettlementLogEntry[]> {
  const entries = await (await getDb()).getAllFromIndex("terminal_settlement_log", "by_merchant", merchantId);
  return entries.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

/** Po udanym POST /api/sync: oznacza paragony jako zsynchronizowane i zapisuje stan (wyzerowane flowCounts). */
export async function markSynced(ids: readonly number[], state: TerminalState): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(["terminal_states", "terminal_settlement_log"], "readwrite");
  const log = tx.objectStore("terminal_settlement_log");
  for (const id of ids) {
    const entry = await log.get(id);
    if (entry) await log.put({ ...entry, synced: true });
  }
  await tx.objectStore("terminal_states").put(state);
  await tx.done;
}

/** Reset demo jednego punktu: stan + rejestr. */
export async function resetTerminal(merchantId: number): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(["terminal_states", "terminal_settlement_log"], "readwrite");
  await tx.objectStore("terminal_states").delete(merchantId);
  const log = tx.objectStore("terminal_settlement_log");
  for (const key of await log.index("by_merchant").getAllKeys(merchantId)) await log.delete(key);
  await tx.done;
}

// ---------------------------------------------------------------------------
// Katalog kluczy terminali
// ---------------------------------------------------------------------------

export async function loadMerchantDirectory(): Promise<MerchantDirectoryEntry[]> {
  const entries = await (await getDb()).getAll("merchant_directory");
  return entries.length > 0 ? entries : [...DEMO_MERCHANT_DIRECTORY];
}
