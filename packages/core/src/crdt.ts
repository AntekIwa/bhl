// Silnik stanu CRDT Gossip i pakowania paczek <= 400 B.
// Strumień 1 (stage1), moduł 9.
//
// Reguły (Technical Plan §4):
// - WalletStateRecord: max(max_tx_seq), max(total_spent), flags |= incoming.flags, min(hop_count);
//   inny last_tx_hash przy tym samym max_tx_seq -> FLAG_FORK_DETECTED.
// - RxNullifierRecord: G-Set (raz widziany = zrealizowany).
// - hop_count: lokalny rekord = 0; przy odbiorze nextHop = incoming + 1; nextHop > LOCAL_MAX_HOPS -> odrzuć.
// Stan jest synchroniczny i czysto w pamięci; trwałość przez toJSON()/fromJSON() (IndexedDB).

import {
  FLAG_FORK_DETECTED,
  GOSSIP_PAYLOAD_MAX_BYTES,
  LOCAL_MAX_HOPS,
  SHORT_HASH_BYTES,
} from "./constants.js";
import { fromHex, pb, toHex } from "./proto.js";
import type { GossipBatch, RxNullifierRecord, WalletStateRecord } from "./proto.js";
import { ErrorCode } from "./types.js";
import type { CrdtRxEntry, CrdtStoreJson, CrdtWalletEntry, LocalTxCheck, MergeResult } from "./types.js";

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
  private readonly wallets = new Map<string, CrdtWalletEntry>();
  private readonly rxNullifiers = new Map<string, CrdtRxEntry>();

  constructor(initial?: CrdtStoreJson) {
    if (initial) {
      for (const w of initial.wallets ?? []) {
        this.wallets.set(w.walletIdShortHex, { ...w });
      }
      for (const rx of initial.rxNullifiers ?? []) {
        this.rxNullifiers.set(rx.rxNullifierHex, { ...rx });
      }
    }
  }

  static fromJSON(json: CrdtStoreJson): CrdtGossipStore {
    return new CrdtGossipStore(json);
  }

  toJSON(): CrdtStoreJson {
    return {
      version: 1,
      wallets: Array.from(this.wallets.values(), (w) => ({ ...w })),
      rxNullifiers: Array.from(this.rxNullifiers.values(), (rx) => ({ ...rx })),
    };
  }

  /** Scala zweryfikowaną (podpis terminala!) paczkę z innego sklepu. */
  mergeBatch(batch: GossipBatch, nowMs: number): MergeResult {
    let walletRecordsMerged = 0;
    let rxRecordsAdded = 0;
    let droppedByHopLimit = 0;
    let newForkFlags = 0;

    for (const rec of batch.wallet_records ?? []) {
      if (
        !rec.wallet_id_short ||
        rec.wallet_id_short.length !== SHORT_HASH_BYTES ||
        !rec.last_tx_hash ||
        rec.last_tx_hash.length !== SHORT_HASH_BYTES
      ) {
        continue;
      }

      const nextHop = (rec.hop_count ?? 0) + 1;
      if (nextHop > LOCAL_MAX_HOPS) {
        droppedByHopLimit++;
        continue;
      }

      const walletIdShortHex = toHex(rec.wallet_id_short);
      const incomingSeq = rec.max_tx_seq ?? 0;
      const incomingSpent = rec.total_spent ?? 0;
      const incomingFlags = rec.flags ?? 0;
      const incomingHashHex = toHex(rec.last_tx_hash);

      const existing = this.wallets.get(walletIdShortHex);
      if (!existing) {
        this.wallets.set(walletIdShortHex, {
          walletIdShortHex,
          maxTxSeq: incomingSeq,
          totalSpent: incomingSpent,
          flags: incomingFlags,
          hopCount: nextHop,
          lastTxHashHex: incomingHashHex,
          receivedAtMs: nowMs,
        });
        walletRecordsMerged++;
        if ((incomingFlags & FLAG_FORK_DETECTED) !== 0) {
          newForkFlags++;
        }
        continue;
      }

      const hadFork = (existing.flags & FLAG_FORK_DETECTED) !== 0;
      let mergedFlags = existing.flags | incomingFlags;
      let maxTxSeq = existing.maxTxSeq;
      let lastTxHashHex = existing.lastTxHashHex;

      if (incomingSeq > existing.maxTxSeq) {
        if (incomingSpent < existing.totalSpent) {
          mergedFlags |= FLAG_FORK_DETECTED;
        }
        maxTxSeq = incomingSeq;
        lastTxHashHex = incomingHashHex;
      } else if (incomingSeq === existing.maxTxSeq) {
        if (incomingHashHex !== existing.lastTxHashHex) {
          mergedFlags |= FLAG_FORK_DETECTED;
        }
      } else if (incomingSpent > existing.totalSpent) {
        mergedFlags |= FLAG_FORK_DETECTED;
      }

      const totalSpent = Math.max(existing.totalSpent, incomingSpent);
      const hopCount = Math.min(existing.hopCount, nextHop);

      const changed =
        maxTxSeq !== existing.maxTxSeq ||
        totalSpent !== existing.totalSpent ||
        mergedFlags !== existing.flags ||
        hopCount < existing.hopCount;

      this.wallets.set(walletIdShortHex, {
        walletIdShortHex,
        maxTxSeq,
        totalSpent,
        flags: mergedFlags,
        hopCount,
        lastTxHashHex,
        receivedAtMs: changed ? nowMs : existing.receivedAtMs,
      });

      walletRecordsMerged++;
      if (!hadFork && (mergedFlags & FLAG_FORK_DETECTED) !== 0) {
        newForkFlags++;
      }
    }

    for (const rx of batch.rx_records ?? []) {
      if (!rx.rx_nullifier || rx.rx_nullifier.length !== SHORT_HASH_BYTES) {
        continue;
      }
      const nextHop = (rx.hop_count ?? 0) + 1;
      if (nextHop > LOCAL_MAX_HOPS) {
        droppedByHopLimit++;
        continue;
      }

      const rxNullifierHex = toHex(rx.rx_nullifier);
      const existing = this.rxNullifiers.get(rxNullifierHex);
      if (!existing) {
        this.rxNullifiers.set(rxNullifierHex, {
          rxNullifierHex,
          hopCount: nextHop,
          receivedAtMs: nowMs,
        });
        rxRecordsAdded++;
      } else if (nextHop < existing.hopCount) {
        existing.hopCount = nextHop;
      }
    }

    return {
      walletRecordsMerged,
      rxRecordsAdded,
      droppedByHopLimit,
      newForkFlags,
    };
  }

  getWallet(walletIdShortHex: string): CrdtWalletEntry | undefined {
    const entry = this.wallets.get(walletIdShortHex);
    return entry ? { ...entry } : undefined;
  }

  hasRxNullifier(rxNullifierHex: string): boolean {
    return this.rxNullifiers.has(rxNullifierHex);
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
  checkAndRecordLocalTx(input: LocalTxInput, nowMs: number): LocalTxCheck {
    const existing = this.wallets.get(input.walletIdShortHex);

    if (existing) {
      if ((existing.flags & FLAG_FORK_DETECTED) !== 0) {
        return { ok: false, error: ErrorCode.FORK_DETECTED };
      }

      if (input.txSeq === existing.maxTxSeq && input.txHashHex === existing.lastTxHashHex) {
        // Idempotentne powtórzenie tej samej transakcji (np. pending_tx) — bez self-forka.
        existing.hopCount = 0;
        existing.receivedAtMs = nowMs;
        if (input.rxNullifierHex && !this.rxNullifiers.has(input.rxNullifierHex)) {
          this.rxNullifiers.set(input.rxNullifierHex, {
            rxNullifierHex: input.rxNullifierHex,
            hopCount: 0,
            receivedAtMs: nowMs,
          });
        }
        return { ok: true };
      }
    }

    if (input.rxNullifierHex && this.rxNullifiers.has(input.rxNullifierHex)) {
      if (existing && input.txSeq <= existing.maxTxSeq) {
        existing.flags |= FLAG_FORK_DETECTED;
        existing.hopCount = 0;
        existing.receivedAtMs = nowMs;
      }
      return { ok: false, error: ErrorCode.RX_ALREADY_DISPENSED };
    }

    if (existing) {
      if (input.txSeq <= existing.maxTxSeq) {
        existing.flags |= FLAG_FORK_DETECTED;
        existing.hopCount = 0;
        existing.receivedAtMs = nowMs;
        return { ok: false, error: ErrorCode.FORK_DETECTED };
      }

      if (
        (input.amountGrosze > 0 && input.cumulativeSpentGrosze < existing.totalSpent + input.amountGrosze) ||
        input.cumulativeSpentGrosze < existing.totalSpent
      ) {
        existing.flags |= FLAG_FORK_DETECTED;
        existing.hopCount = 0;
        existing.receivedAtMs = nowMs;
        return { ok: false, error: ErrorCode.FORK_DETECTED };
      }
    }

    if (input.cumulativeSpentGrosze > input.maxTotalGrosze) {
      return { ok: false, error: ErrorCode.WALLET_LIMIT_EXCEEDED };
    }

    this.wallets.set(input.walletIdShortHex, {
      walletIdShortHex: input.walletIdShortHex,
      maxTxSeq: input.txSeq,
      totalSpent: Math.max(existing?.totalSpent ?? 0, input.cumulativeSpentGrosze),
      flags: existing?.flags ?? 0,
      hopCount: 0,
      lastTxHashHex: input.txHashHex,
      receivedAtMs: nowMs,
    });

    if (input.rxNullifierHex) {
      this.rxNullifiers.set(input.rxNullifierHex, {
        rxNullifierHex: input.rxNullifierHex,
        hopCount: 0,
        receivedAtMs: nowMs,
      });
    }

    return { ok: true };
  }

  /**
   * Paczka wychodząca w kolejności: 1. portfele z FLAG_FORK_DETECTED, 2. rx_nullifiers,
   * 3. pozostałe portfele wg receivedAtMs malejąco — aż do wyczerpania `maxBytes`
   * (rozmiar zakodowanego GossipBatch, BEZ koperty — domyślnie GOSSIP_PAYLOAD_MAX_BYTES,
   * tak by podpisana koperta zmieściła się w GOSSIP_BATCH_MAX_RAW_BYTES = 400 B).
   */
  buildOutboundBatch(sourceDistrict: number, maxBytes: number = GOSSIP_PAYLOAD_MAX_BYTES): GossipBatch {
    const walletRecords: WalletStateRecord[] = [];
    const rxRecords: RxNullifierRecord[] = [];
    const batch: GossipBatch = {
      source_district: sourceDistrict,
      wallet_records: walletRecords,
      rx_records: rxRecords,
    };

    if (pb.GossipBatch.encode(batch).finish().length > maxBytes) {
      return { source_district: sourceDistrict, wallet_records: [], rx_records: [] };
    }

    const toProtoWallet = (w: CrdtWalletEntry): WalletStateRecord => ({
      wallet_id_short: fromHex(w.walletIdShortHex),
      max_tx_seq: w.maxTxSeq,
      total_spent: w.totalSpent,
      flags: w.flags,
      hop_count: w.hopCount,
      last_tx_hash: fromHex(w.lastTxHashHex),
    });

    const toProtoRx = (rx: CrdtRxEntry): RxNullifierRecord => ({
      rx_nullifier: fromHex(rx.rxNullifierHex),
      hop_count: rx.hopCount,
    });

    const byRecent = <T extends { receivedAtMs: number }>(a: T, b: T) => b.receivedAtMs - a.receivedAtMs;

    const activeWallets = Array.from(this.wallets.values()).filter((w) => w.hopCount < LOCAL_MAX_HOPS);
    const forkWallets = activeWallets.filter((w) => (w.flags & FLAG_FORK_DETECTED) !== 0).sort(byRecent);
    const regularWallets = activeWallets.filter((w) => (w.flags & FLAG_FORK_DETECTED) === 0).sort(byRecent);
    const rxList = Array.from(this.rxNullifiers.values())
      .filter((rx) => rx.hopCount < LOCAL_MAX_HOPS)
      .sort(byRecent);

    const tryPushWallet = (w: CrdtWalletEntry): boolean => {
      walletRecords.push(toProtoWallet(w));
      if (pb.GossipBatch.encode(batch).finish().length <= maxBytes) {
        return true;
      }
      walletRecords.pop();
      return false;
    };

    const tryPushRx = (rx: CrdtRxEntry): boolean => {
      rxRecords.push(toProtoRx(rx));
      if (pb.GossipBatch.encode(batch).finish().length <= maxBytes) {
        return true;
      }
      rxRecords.pop();
      return false;
    };

    for (const w of forkWallets) {
      if (!tryPushWallet(w)) break;
    }

    for (const rx of rxList) {
      if (!tryPushRx(rx)) break;
    }

    for (const w of regularWallets) {
      if (!tryPushWallet(w)) break;
    }

    return batch;
  }

  stats(): { walletRecords: number; rxRecords: number; forkFlagged: number } {
    let forkFlagged = 0;
    for (const w of this.wallets.values()) {
      if ((w.flags & FLAG_FORK_DETECTED) !== 0) {
        forkFlagged++;
      }
    }
    return {
      walletRecords: this.wallets.size,
      rxRecords: this.rxNullifiers.size,
      forkFlagged,
    };
  }
}

/** Pusty stan CRDT (nowy terminal). */
export function emptyCrdtJson(): CrdtStoreJson {
  return { version: 1, wallets: [] as CrdtWalletEntry[], rxNullifiers: [] as CrdtRxEntry[] };
}
