// Wykrywanie nadużyć przy rozliczeniu paragonów (POST /api/sync), po zapisaniu paragonu w settled_transactions:
// - klon e-Recepty: ten sam rx_nullifier w innym paragonie (bez danych pacjenta);
// - podwójne wydanie: ten sam wallet_id i tx_seq, inny tx_hash (para dowodowa: najwcześniejszy paragon grupy);
// - manipulacja sumą wydatków: rosnący tx_seq przy zamrożonej lub cofniętej cumulative_spent_grosze.
// Pary są zapisywane chronologicznie (wcześniejszy -> późniejszy), niezależnie od kolejności synchronizacji.
import type { DatabaseSync } from "node:sqlite";
import type { OpenedReceipt } from "@mtarcza/core";

/** Paragon z bieżącej paczki synchronizacji, już zapisany w settled_transactions. */
export interface SettledReceipt {
  receipt: OpenedReceipt;
  rawB64Url: string;
  merchantId: number;
  /** rx_nullifier liczony tylko dla e-Recepty zrealizowanej w aptece, inaczej null. */
  rxNullifier: string | null;
}

/** Strona pary dowodowej: punkt i oryginalna koperta paragonu. */
interface EvidenceSide {
  merchantId: number;
  envelopeB64Url: string;
}

interface TimedRow {
  tx_hash: string;
  merchant_id: number;
  merchant_timestamp_sec: number;
}

interface SeqConflictRow extends TimedRow {
  raw_envelope_b64url: string;
  rx_nullifier: string | null;
}

interface ChainRow {
  tx_seq: number;
  merchant_id: number;
  amount_grosze: number;
  cumulative_spent_grosze: number;
  raw_envelope_b64url: string;
}

/** Czy zapisany paragon jest wcześniejszy niż `r` wg zegara sklepu (remis rozstrzyga tx_hash). */
function isEarlier(row: TimedRow, r: OpenedReceipt): boolean {
  return (
    row.merchant_timestamp_sec < r.merchantTimestampSec ||
    (row.merchant_timestamp_sec === r.merchantTimestampSec && row.tx_hash < r.txHashHex)
  );
}

/** Czy suma wydatków późniejszego paragonu łańcucha nie uwzględnia wcześniejszego (zamrożona lub cofnięta suma). */
function breaksSpentChain(earlierSpent: number, laterAmount: number, laterSpent: number): boolean {
  return (laterAmount > 0 && laterSpent < earlierSpent + laterAmount) || laterSpent < earlierSpent;
}

export interface ConflictDetector {
  /** Zapisuje klon e-Recepty, jeśli ten sam rx_nullifier był już użyty. */
  checkRxClone(s: SettledReceipt, nowSec: number): { isClone: boolean; newAlert: boolean };
  /**
   * Zapisuje podwójne wydanie albo manipulację sumą wydatków. Para dwóch realizacji tej samej e-Recepty
   * (`isRxClone`) jest już raportowana jako klon, więc nie powstaje dla niej drugi alert.
   * Zwraca true, gdy zapisano nowy fork.
   */
  checkFork(s: SettledReceipt, isRxClone: boolean, nowSec: number): boolean;
}

export function createConflictDetector(db: DatabaseSync): ConflictDetector {
  // Najwcześniejszy (wg zegara sklepu) inny paragon tego samego portfela i tx_seq — para dowodowa forka.
  const findFirstSeqConflict = db.prepare(
    `SELECT tx_hash, merchant_id, raw_envelope_b64url, rx_nullifier, merchant_timestamp_sec FROM settled_transactions
     WHERE wallet_id = ? AND tx_seq = ? AND tx_hash <> ?
     ORDER BY merchant_timestamp_sec, tx_hash LIMIT 1`,
  );
  const findFirstRxUse = db.prepare(
    `SELECT tx_hash, merchant_id, merchant_timestamp_sec FROM settled_transactions
     WHERE rx_nullifier = ? AND tx_hash <> ?
     ORDER BY merchant_timestamp_sec, tx_hash LIMIT 1`,
  );
  const findPrevWalletTx = db.prepare(
    `SELECT tx_seq, merchant_id, amount_grosze, cumulative_spent_grosze, raw_envelope_b64url
     FROM settled_transactions
     WHERE wallet_id = ? AND tx_seq < ?
     ORDER BY tx_seq DESC, merchant_timestamp_sec ASC LIMIT 1`,
  );
  const findNextWalletTx = db.prepare(
    `SELECT tx_seq, merchant_id, amount_grosze, cumulative_spent_grosze, raw_envelope_b64url
     FROM settled_transactions
     WHERE wallet_id = ? AND tx_seq > ?
     ORDER BY tx_seq ASC, merchant_timestamp_sec ASC LIMIT 1`,
  );
  const findPesel = db.prepare("SELECT pesel_hash FROM active_leases WHERE wallet_id = ?");
  const insertFork = db.prepare(
    `INSERT INTO detected_forks
       (wallet_id, pesel_hash, conflicting_seq, merchant_a, merchant_b, receipt_a_b64url, receipt_b_b64url, detected_at_sec)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertRxClone = db.prepare(
    `INSERT INTO detected_rx_clones (rx_nullifier, merchant_a, merchant_b, detected_at_sec) VALUES (?, ?, ?, ?)
     ON CONFLICT (rx_nullifier) DO NOTHING`,
  );

  /** Alert z kontem do windykacji: PESEL z dzierżawy portfela (wiersz zostaje także po unieważnieniu). */
  const recordFork = (walletId: string, seq: number, a: EvidenceSide, b: EvidenceSide, nowSec: number) => {
    const pesel = (findPesel.get(walletId) as { pesel_hash: string } | undefined)?.pesel_hash ?? null;
    insertFork.run(walletId, pesel, seq, a.merchantId, b.merchantId, a.envelopeB64Url, b.envelopeB64Url, nowSec);
  };

  const sideOf = (row: { merchant_id: number; raw_envelope_b64url: string }): EvidenceSide => ({
    merchantId: row.merchant_id,
    envelopeB64Url: row.raw_envelope_b64url,
  });

  return {
    checkRxClone(s, nowSec) {
      if (!s.rxNullifier) return { isClone: false, newAlert: false };
      const first = findFirstRxUse.get(s.rxNullifier, s.receipt.txHashHex) as TimedRow | undefined;
      if (!first) return { isClone: false, newAlert: false };
      const [merchantA, merchantB] = isEarlier(first, s.receipt)
        ? [first.merchant_id, s.merchantId]
        : [s.merchantId, first.merchant_id];
      const { changes } = insertRxClone.run(s.rxNullifier, merchantA, merchantB, nowSec);
      return { isClone: true, newAlert: Number(changes) > 0 };
    },

    checkFork(s, isRxClone, nowSec) {
      const r = s.receipt;
      const current: EvidenceSide = { merchantId: s.merchantId, envelopeB64Url: s.rawB64Url };

      const other = findFirstSeqConflict.get(r.walletId, r.txSeq, r.txHashHex) as SeqConflictRow | undefined;
      if (other && !(isRxClone && other.rx_nullifier === s.rxNullifier)) {
        const [a, b] = isEarlier(other, r) ? [sideOf(other), current] : [current, sideOf(other)];
        recordFork(r.walletId, r.txSeq, a, b, nowSec);
        return true;
      }

      const prev = findPrevWalletTx.get(r.walletId, r.txSeq) as ChainRow | undefined;
      if (prev && breaksSpentChain(prev.cumulative_spent_grosze, r.amountGrosze, r.cumulativeSpentGrosze)) {
        recordFork(r.walletId, r.txSeq, sideOf(prev), current, nowSec);
        return true;
      }

      const next = findNextWalletTx.get(r.walletId, r.txSeq) as ChainRow | undefined;
      if (next && breaksSpentChain(r.cumulativeSpentGrosze, next.amount_grosze, next.cumulative_spent_grosze)) {
        recordFork(r.walletId, next.tx_seq, current, sideOf(next), nowSec);
        return true;
      }
      return false;
    },
  };
}
