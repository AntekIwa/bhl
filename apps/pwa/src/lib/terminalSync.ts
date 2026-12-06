// Synchronizacja terminala z Centralą (POST /api/sync): ręczna (przycisk) i automatyczna po powrocie sieci.
// Zawsze czyta świeży stan i rejestr z IndexedDB, a nie ze stanu Reacta, żeby nie wysłać nieaktualnych danych.
import {
  buildSyncUpload,
  flowCountsToEdges,
  type DemoMerchant,
  type SettlementLogEntry,
  type SyncResponse,
  type TerminalState,
} from "@mtarcza/core";
import { postSync } from "./api";
import { getMerchantContext } from "./trust";
import { listSettlements, loadTerminalState, markSyncedDelta } from "../storage/db";

/** Opóźnienie pierwszej próby: kasjer zdąży wystawić kod następnemu klientowi bez czekania na sieć. */
export const AUTO_SYNC_DELAY_MS = 2_000;
/** Ponawianie, póki zostały niewysłane dane (navigator.onLine bywa „online” bez dostępu do Centrali). */
export const AUTO_SYNC_RETRY_MS = 30_000;

export interface AutoSyncConditions {
  /** Terminal aktywowany na tym telefonie (ma klucz do podpisu paczki). */
  activated: boolean;
  online: boolean;
  /** Ekran formularza i żadna akcja kasjera w toku: nie ścigamy się z zapisem nowej transakcji. */
  idle: boolean;
  unsyncedReceipts: number;
  pendingFlowEdges: number;
}

export function shouldAutoSync(c: AutoSyncConditions): boolean {
  return c.activated && c.online && c.idle && (c.unsyncedReceipts > 0 || c.pendingFlowEdges > 0);
}

export interface TerminalSyncOutcome {
  response: SyncResponse;
  state: TerminalState | undefined;
  log: SettlementLogEntry[];
}

/** Wysyła niewysłane paragony i przepływy. `null` = nie było czego wysyłać. */
export async function syncTerminal(merchant: DemoMerchant): Promise<TerminalSyncOutcome | null> {
  const state = await loadTerminalState(merchant.merchantId);
  const unsynced = (await listSettlements(merchant.merchantId)).filter((e) => !e.synced);
  const sentFlowCounts = { ...(state?.flowCounts ?? {}) };
  const hasFlows = Object.values(sentFlowCounts).some((n) => n > 0);
  if (unsynced.length === 0 && !hasFlows) return null;

  const ctx = await getMerchantContext(merchant);
  const body = await buildSyncUpload(
    ctx,
    unsynced.map((e) => e.receiptEnvelopeB64Url),
    flowCountsToEdges(sentFlowCounts),
    // Paragony odrzucone offline: Centrala zapisuje je do audytu, ale nie wypłaca za nie sklepowi.
    unsynced.filter((e) => e.status === "FORK_REJECTED").map((e) => e.txHashHex),
  );
  const response = await postSync(body);
  const next = await markSyncedDelta(
    merchant.merchantId,
    unsynced.map((e) => e.id).filter((id): id is number => id !== undefined),
    sentFlowCounts,
  );
  return { response, state: next, log: await listSettlements(merchant.merchantId) };
}
