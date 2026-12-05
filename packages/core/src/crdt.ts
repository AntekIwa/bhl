// Silnik stanu CRDT Gossip i pakowania paczek <= 400 B.
// Etap 0: ZAMROŻONE SYGNATURY + zaślepki. Implementuje Strumień 1 (feat/core-crypto), moduł 9.
//
// Reguły (Technical Plan §4):
// - WalletStateRecord: max(max_tx_seq), max(total_spent), flags |= incoming.flags, min(hop_count);
//   inny last_tx_hash przy tym samym max_tx_seq -> FLAG_FORK_DETECTED.
// - RxNullifierRecord: G-Set (raz widziany = zrealizowany).
// - hop_count: lokalny rekord = 0; przy odbiorze nextHop = incoming + 1; nextHop > LOCAL_MAX_HOPS -> odrzuć.
// Stan jest synchroniczny i czysto w pamięci; trwałość przez toJSON()/fromJSON() (IndexedDB).

import { GOSSIP_PAYLOAD_MAX_BYTES } from "./constants.js";
import type { GossipBatch } from "./proto.js";
import type { CrdtRxEntry, CrdtStoreJson, CrdtWalletEntry, LocalTxCheck, MergeResult } from "./types.js";
import { notImplemented } from "./stub.js";

/** Dane zweryfikowanego paragonu potrzebne do Kroku 3, punkty 7–9. */
export interface LocalTxInput {
  walletIdShortHex: string;
  txSeq: number;
  amountGrosze: number;
  cumulativeSpentGrosze: number;
  maxTotalGrosze: number;
  txHashHex: string;
  /** Obecny przy realizacji e-Recepty. */
  rxNullifierHex?: string;
}

export class CrdtGossipStore {
  constructor(_initial?: CrdtStoreJson) {}

  static fromJSON(json: CrdtStoreJson): CrdtGossipStore {
    return new CrdtGossipStore(json);
  }

  toJSON(): CrdtStoreJson {
    return notImplemented("CrdtGossipStore.toJSON");
  }

  /** Scala zweryfikowaną (podpis terminala!) paczkę z innego sklepu. */
  mergeBatch(_batch: GossipBatch, _nowMs: number): MergeResult {
    return notImplemented("CrdtGossipStore.mergeBatch");
  }

  getWallet(_walletIdShortHex: string): CrdtWalletEntry | undefined {
    return notImplemented("CrdtGossipStore.getWallet");
  }

  hasRxNullifier(_rxNullifierHex: string): boolean {
    return notImplemented("CrdtGossipStore.hasRxNullifier");
  }

  /**
   * Sprawdza niezmienniki Kroku 3 (pkt 7–8) i aktualizuje stan (hop_count = 0):
   * - FLAG_FORK_DETECTED na portfelu -> FORK_DETECTED
   * - tx_seq <= known_max_tx_seq i inny tx_hash -> FORK_DETECTED (+ ustawia flagę)
   * - tx_seq == known_max_tx_seq i ten sam tx_hash -> ok (idempotentne powtórzenie pending_tx, bez self-forka)
   * - tx_seq > known i amount > 0 i cumulative < known_spent + amount -> FORK_DETECTED (+ flaga)
   * - cumulative > maxTotalGrosze -> WALLET_LIMIT_EXCEEDED (bez flagi)
   * - rx_nullifier już w G-Set -> RX_ALREADY_DISPENSED
   * Przy ok: zapisuje max_tx_seq/total_spent/last_tx_hash i dodaje rx_nullifier do G-Set.
   */
  checkAndRecordLocalTx(_input: LocalTxInput, _nowMs: number): LocalTxCheck {
    return notImplemented("CrdtGossipStore.checkAndRecordLocalTx");
  }

  /**
   * Paczka wychodząca w kolejności: 1. portfele z FLAG_FORK_DETECTED, 2. rx_nullifiers,
   * 3. pozostałe portfele wg receivedAtMs malejąco — aż do wyczerpania `maxBytes`
   * (rozmiar zakodowanego GossipBatch, BEZ koperty — domyślnie GOSSIP_PAYLOAD_MAX_BYTES,
   * tak by podpisana koperta zmieściła się w GOSSIP_BATCH_MAX_RAW_BYTES = 400 B).
   */
  buildOutboundBatch(_sourceDistrict: number, _maxBytes: number = GOSSIP_PAYLOAD_MAX_BYTES): GossipBatch {
    return notImplemented("CrdtGossipStore.buildOutboundBatch");
  }

  stats(): { walletRecords: number; rxRecords: number; forkFlagged: number } {
    return notImplemented("CrdtGossipStore.stats");
  }
}

/** Pusty stan CRDT (nowy terminal). */
export function emptyCrdtJson(): CrdtStoreJson {
  return { version: 1, wallets: [] as CrdtWalletEntry[], rxNullifiers: [] as CrdtRxEntry[] };
}
