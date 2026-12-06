// Trwały zapis IndexedDB (moduł 12). Baza `mtarcza-db` v2.
//
// Object stores:
// - client_wallet            klucz = profileId (demo: kilka portfeli na jednym urządzeniu, np. Oszust + Uczciwy
//                            Klient na jednym laptopie). Klucz prywatny CryptoKey (extractable: false) trzymany
//                            przez structured clone — nigdy w snapshocie rollbacku.
// - terminal_states          keyPath = merchantId (stan każdego z punktów demo jest odizolowany).
// - terminal_settlement_log  autoIncrement, indeks po merchantId — pełny rejestr rozliczeniowy, bez ewikcji.
// - merchant_directory       keyPath = merchantId — katalog kluczy publicznych AKTYWOWANYCH terminali, pobierany
//                            z Centrali (GET /api/merchants/directory) i cache'owany na czas blackoutu.
// - terminal_keys            keyPath = merchantId — klucz prywatny terminala (CryptoKey, extractable: false),
//                            wygenerowany na tym urządzeniu przy aktywacji kodem ze sztabu (v2).

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import {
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
  /**
   * Stan portfela sprzed zwrotu certyfikatu. Centrala przy ponownym pobraniu na tym telefonie zwraca ten sam
   * wallet_id (dopóki portfel jest ważny), więc numeracja tx_seq i suma wydatków muszą być kontynuowane.
   */
  retiredWallet?: ClientWalletState | null;
  /** Demo ataku Rollback (CUJ 2 / CUJ 3). */
  rollbackSnapshot: ClientRollbackSnapshot | null;
}

export interface TerminalKeyRecord {
  merchantId: number;
  /** Klucz prywatny terminala (ECDSA P-256, extractable: false) — nigdy nie opuszcza urządzenia. */
  privateKey: CryptoKey;
  /** 65 B raw klucza publicznego w Base64url (zarejestrowany w Centrali). */
  publicKeyRawB64Url: string;
  enrolledAtSec: number;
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
  terminal_keys: {
    key: number;
    value: TerminalKeyRecord;
  };
}

const DB_NAME = "mtarcza-db";
const DB_VERSION = 2;

let dbPromise: Promise<IDBPDatabase<MTarczaDB>> | null = null;

export function getDb(): Promise<IDBPDatabase<MTarczaDB>> {
  dbPromise ??= openDB<MTarczaDB>(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion, _newVersion, tx) {
      if (oldVersion < 1) {
        db.createObjectStore("client_wallet", { keyPath: "profileId" });
        db.createObjectStore("terminal_states", { keyPath: "merchantId" });
        const log = db.createObjectStore("terminal_settlement_log", { keyPath: "id", autoIncrement: true });
        log.createIndex("by_merchant", "merchantId");
        db.createObjectStore("merchant_directory", { keyPath: "merchantId" });
      } else {
        // v1 miała wbudowane klucze demo (wspólne dla wszystkich instalacji) — już nieważne.
        void tx.objectStore("merchant_directory").clear();
      }
      if (oldVersion < 2) db.createObjectStore("terminal_keys", { keyPath: "merchantId" });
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
export async function saveClientWallet(
  profileId: string,
  wallet: ClientWalletState | null,
): Promise<ClientWalletRecord> {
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

/**
 * Po udanym POST /api/sync, w JEDNEJ transakcji na najświeższym stanie z bazy: oznacza wysłane paragony
 * i odejmuje od liczników przepływów dokładnie to, co wysłano (przepływy to delty sumowane w Centrali).
 * Nie nadpisuje reszty stanu (pendingRequest, CRDT), więc synchronizacja w tle nie zgubi zmian kasjera.
 */
export async function markSyncedDelta(
  merchantId: number,
  ids: readonly number[],
  sentFlowCounts: Readonly<Record<string, number>>,
): Promise<TerminalState | undefined> {
  const db = await getDb();
  const tx = db.transaction(["terminal_states", "terminal_settlement_log"], "readwrite");
  const log = tx.objectStore("terminal_settlement_log");
  for (const id of ids) {
    const entry = await log.get(id);
    if (entry) await log.put({ ...entry, synced: true });
  }
  const states = tx.objectStore("terminal_states");
  const current = await states.get(merchantId);
  let next: TerminalState | undefined;
  if (current) {
    const flowCounts: Record<string, number> = {};
    for (const [edge, count] of Object.entries(current.flowCounts)) {
      const left = count - (sentFlowCounts[edge] ?? 0);
      if (left > 0) flowCounts[edge] = left;
    }
    next = { ...current, flowCounts };
    await states.put(next);
  }
  await tx.done;
  return next;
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

/** Ostatni pobrany katalog (pusty, dopóki urządzenie ani razu nie połączyło się z Centralą). */
export async function loadMerchantDirectory(): Promise<MerchantDirectoryEntry[]> {
  return (await getDb()).getAll("merchant_directory");
}

/** Zastępuje cały katalog świeżym z Centrali (aktywacje i podmiany kluczy terminali). */
export async function saveMerchantDirectory(entries: readonly MerchantDirectoryEntry[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction("merchant_directory", "readwrite");
  await tx.store.clear();
  for (const entry of entries) await tx.store.put({ ...entry });
  await tx.done;
}

// ---------------------------------------------------------------------------
// Klucze aktywowanych terminali
// ---------------------------------------------------------------------------

export async function loadTerminalKey(merchantId: number): Promise<TerminalKeyRecord | undefined> {
  return (await getDb()).get("terminal_keys", merchantId);
}

export async function saveTerminalKey(record: TerminalKeyRecord): Promise<void> {
  await (await getDb()).put("terminal_keys", record);
}

/** ID punktów aktywowanych na tym urządzeniu. */
export async function listTerminalKeyIds(): Promise<number[]> {
  return (await (await getDb()).getAll("terminal_keys")).map((r) => r.merchantId).sort((a, b) => a - b);
}
