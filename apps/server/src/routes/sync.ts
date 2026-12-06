// POST /api/sync — rozliczenie paragonów offline, wykrywanie forków i klonów e-Recept, przepływy dzielnic.
// GET /api/dashboard/telemetry — obraz sytuacji dla sztabu kryzysowego.
//
// Polityka rozliczenia (model funduszu gwarancyjnego, Risks & Mitigations):
// - każdy ważny paragon (podpis CA na certyfikacie + podpis klienta + amount <= max_tx), który sklep PRZYJĄŁ
//   offline, jest wypłacany — także gdy później okaże się podwójnym wydaniem (fundusz pokrywa, Centrala
//   windykuje od oszusta z konta przypisanego do wallet_id);
// - paragony, które terminal ODRZUCIŁ offline (SyncUpload.rejected_tx_hashes), trafiają wyłącznie do audytu
//   i wykrywania konfliktów (status REJECTED_OFFLINE, bez wypłaty);
// - fork jest zapisywany raz na każdy sprzeczny paragon, w parze z najwcześniejszym paragonem grupy
//   (ten sam wallet_id i tx_seq); konflikt tego samego rx_nullifier jest raportowany jako klon e-Recepty.
import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import {
  DEMO_DISTRICTS,
  ErrorCode,
  ProductCategory,
  envelopeToB64Url,
  openPaymentReceipt,
  openSyncUpload,
  type OpenedReceipt,
  type SyncResponse,
  type TelemetryDashboardResponse,
} from "@mtarcza/core";
import { inTransaction } from "../db/schema.js";
import { errorBody, type AppContext } from "../context.js";

interface VerifiedReceipt {
  receipt: OpenedReceipt;
  rawB64Url: string;
}

const districtName = (id: number) => DEMO_DISTRICTS.find((d) => d.districtId === id)?.name ?? `Dzielnica ${id}`;

export function registerSyncRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { db } = ctx;

  const insertTx = db.prepare(
    `INSERT OR IGNORE INTO settled_transactions
       (tx_hash, wallet_id, merchant_id, district_id, amount_grosze, cumulative_spent_grosze, category,
        tx_seq, prev_tx_hash, rx_nullifier, status, raw_envelope_b64url, merchant_timestamp_sec, synced_at_sec)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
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
    `SELECT tx_hash, tx_seq, merchant_id, amount_grosze, cumulative_spent_grosze, raw_envelope_b64url
     FROM settled_transactions
     WHERE wallet_id = ? AND tx_seq < ?
     ORDER BY tx_seq DESC, merchant_timestamp_sec ASC LIMIT 1`,
  );
  const findNextWalletTx = db.prepare(
    `SELECT tx_hash, tx_seq, merchant_id, amount_grosze, cumulative_spent_grosze, raw_envelope_b64url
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
  const markUpload = db.prepare(
    "INSERT OR IGNORE INTO sync_uploads (upload_hash, merchant_id, received_at_sec) VALUES (?, ?, ?)",
  );
  const addFlow = db.prepare(
    `INSERT INTO district_flows (from_district, to_district, crossing_count) VALUES (?, ?, ?)
     ON CONFLICT (from_district, to_district) DO UPDATE SET crossing_count = crossing_count + excluded.crossing_count`,
  );

  app.post("/api/sync", async (req, reply) => {
    const body = req.body;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      return reply
        .code(415)
        .send(errorBody("BAD_REQUEST", "Body: application/octet-stream z SignedEnvelope(PAYLOAD_SYNC_UPLOAD)"));
    }

    const upload = await openSyncUpload(new Uint8Array(body), ctx.trust);
    if (!upload.ok) {
      const status = upload.error === ErrorCode.MALFORMED_FRAME ? 400 : 401;
      return reply.code(status).send(errorBody(upload.error, upload.detail ?? "Niepoprawna paczka synchronizacji"));
    }
    const { merchantId, receipts, flows } = upload.value;
    const rejected = new Set(upload.value.rejectedTxHashesHex);
    const merchantMeta = ctx.directory.get(merchantId);
    // Dzielnica z katalogu (zaufane źródło), nie z deklaracji w paczce.
    const districtId = merchantMeta?.districtId ?? upload.value.districtId;
    const isPharmacy = !merchantMeta || merchantMeta.merchantType === "PHARMACY";

    // 1. Weryfikacja kryptograficzna (asynchroniczna) poza transakcją.
    let invalidRejected = 0;
    const verified: VerifiedReceipt[] = [];
    for (const env of receipts) {
      const opened = await openPaymentReceipt(env, ctx.trust);
      if (
        !opened.ok ||
        opened.value.merchantId !== merchantId || // terminal rozlicza wyłącznie własne paragony
        opened.value.amountGrosze > opened.value.maxTxGrosze ||
        opened.value.cumulativeSpentGrosze > opened.value.maxTotalGrosze ||
        opened.value.cumulativeSpentGrosze < opened.value.amountGrosze ||
        (opened.value.category === ProductCategory.CATEGORY_PRESCRIPTION &&
          (!opened.value.rxNullifierHex || !isPharmacy)) ||
        (opened.value.merchantTimestampSec > 0 && opened.value.merchantTimestampSec >= opened.value.certValidUntilSec)
      ) {
        invalidRejected++;
        continue;
      }
      verified.push({ receipt: opened.value, rawB64Url: envelopeToB64Url(env) });
    }

    // 2. Zapis i detekcja konfliktów — synchronicznie, w jednej transakcji.
    const now = ctx.now();
    const uploadHash = createHash("sha256").update(body).digest("hex");
    const result = inTransaction(db, (): SyncResponse => {
      const res: SyncResponse = {
        acceptedReceipts: 0,
        duplicateIgnored: 0,
        invalidRejected,
        newForksDetected: 0,
        newRxClonesDetected: 0,
      };

      for (const { receipt: r, rawB64Url } of verified) {
        const effectiveRxNullifier =
          r.category === ProductCategory.CATEGORY_PRESCRIPTION && isPharmacy ? (r.rxNullifierHex ?? null) : null;
        const { changes } = insertTx.run(
          r.txHashHex,
          r.walletId,
          merchantId,
          districtId,
          r.amountGrosze,
          r.cumulativeSpentGrosze,
          r.category,
          r.txSeq,
          r.prevTxHashHex,
          effectiveRxNullifier,
          rejected.has(r.txHashHex) ? "REJECTED_OFFLINE" : "SETTLED",
          rawB64Url,
          r.merchantTimestampSec,
          now,
        );
        if (Number(changes) === 0) {
          res.duplicateIgnored++;
          continue;
        }
        res.acceptedReceipts++;

        // Klon e-Recepty: ten sam rx_nullifier w innym paragonie (bez danych pacjenta).
        let rxClone = false;
        if (effectiveRxNullifier) {
          const first = findFirstRxUse.get(effectiveRxNullifier, r.txHashHex) as
            { tx_hash: string; merchant_id: number; merchant_timestamp_sec: number } | undefined;
          if (first) {
            rxClone = true;
            const firstIsEarlier =
              first.merchant_timestamp_sec < r.merchantTimestampSec ||
              (first.merchant_timestamp_sec === r.merchantTimestampSec && first.tx_hash < r.txHashHex);
            const merchantA = firstIsEarlier ? first.merchant_id : merchantId;
            const merchantB = firstIsEarlier ? merchantId : first.merchant_id;
            const { changes: cloneChanges } = insertRxClone.run(effectiveRxNullifier, merchantA, merchantB, now);
            if (Number(cloneChanges) > 0) res.newRxClonesDetected++;
          }
        }

        // Podwójne wydanie pieniędzy: ten sam wallet_id i tx_seq, inny tx_hash. Para chronologicznie
        // (wcześniejszy -> późniejszy, niezależnie od kolejności synchronizacji), a para dwóch
        // realizacji tej samej e-Recepty jest już raportowana jako klon.
        let forkRecorded = false;
        const other = findFirstSeqConflict.get(r.walletId, r.txSeq, r.txHashHex) as
          | {
              tx_hash: string;
              merchant_id: number;
              raw_envelope_b64url: string;
              rx_nullifier: string | null;
              merchant_timestamp_sec: number;
            }
          | undefined;
        if (other && !(rxClone && other.rx_nullifier === effectiveRxNullifier)) {
          const pesel = (findPesel.get(r.walletId) as { pesel_hash: string } | undefined)?.pesel_hash ?? null;
          const otherIsEarlier =
            other.merchant_timestamp_sec < r.merchantTimestampSec ||
            (other.merchant_timestamp_sec === r.merchantTimestampSec && other.tx_hash < r.txHashHex);
          const mA = otherIsEarlier ? other.merchant_id : merchantId;
          const mB = otherIsEarlier ? merchantId : other.merchant_id;
          const envA = otherIsEarlier ? other.raw_envelope_b64url : rawB64Url;
          const envB = otherIsEarlier ? rawB64Url : other.raw_envelope_b64url;
          insertFork.run(r.walletId, pesel, r.txSeq, mA, mB, envA, envB, now);
          res.newForksDetected++;
          forkRecorded = true;
        }

        // Wykrywanie manipulacji cumulative_spent_grosze przy rosnącym tx_seq (np. 1->2->3->4 z zamrożoną sumą).
        if (!forkRecorded) {
          const prev = findPrevWalletTx.get(r.walletId, r.txSeq) as
            | {
                tx_hash: string;
                tx_seq: number;
                merchant_id: number;
                amount_grosze: number;
                cumulative_spent_grosze: number;
                raw_envelope_b64url: string;
              }
            | undefined;
          const prevViolation =
            prev !== undefined &&
            ((r.amountGrosze > 0 && r.cumulativeSpentGrosze < prev.cumulative_spent_grosze + r.amountGrosze) ||
              r.cumulativeSpentGrosze < prev.cumulative_spent_grosze);

          if (prevViolation && prev) {
            const pesel = (findPesel.get(r.walletId) as { pesel_hash: string } | undefined)?.pesel_hash ?? null;
            insertFork.run(
              r.walletId,
              pesel,
              r.txSeq,
              prev.merchant_id,
              merchantId,
              prev.raw_envelope_b64url,
              rawB64Url,
              now,
            );
            res.newForksDetected++;
          } else {
            const next = findNextWalletTx.get(r.walletId, r.txSeq) as
              | {
                  tx_hash: string;
                  tx_seq: number;
                  merchant_id: number;
                  amount_grosze: number;
                  cumulative_spent_grosze: number;
                  raw_envelope_b64url: string;
                }
              | undefined;
            const nextViolation =
              next !== undefined &&
              ((next.amount_grosze > 0 &&
                next.cumulative_spent_grosze < r.cumulativeSpentGrosze + next.amount_grosze) ||
                next.cumulative_spent_grosze < r.cumulativeSpentGrosze);
            if (nextViolation && next) {
              const pesel = (findPesel.get(r.walletId) as { pesel_hash: string } | undefined)?.pesel_hash ?? null;
              insertFork.run(
                r.walletId,
                pesel,
                next.tx_seq,
                merchantId,
                next.merchant_id,
                rawB64Url,
                next.raw_envelope_b64url,
                now,
              );
              res.newForksDetected++;
            }
          }
        }
      }

      // Przepływy dzielnic: tylko przy pierwszym przyjęciu tych samych bajtów (retry nie dubluje liczników).
      const { changes: firstUpload } = markUpload.run(uploadHash, merchantId, now);
      if (Number(firstUpload) > 0) {
        for (const f of flows) {
          const from = f.from_district ?? 0;
          const to = f.to_district ?? 0;
          const count = f.crossing_count ?? 0;
          if (from > 0 && to > 0 && from !== to && count > 0) addFlow.run(from, to, count);
        }
      }
      return res;
    });

    req.log.info({ merchantId, ...result }, "sync");
    return result;
  });

  // ---------------------------------------------------------------------------
  // Telemetria sztabu
  // ---------------------------------------------------------------------------

  const qSettlements = db.prepare(
    `SELECT t.merchant_id,
            SUM(t.status = 'SETTLED') AS tx_count,
            COALESCE(SUM(CASE WHEN t.status = 'SETTLED' THEN t.amount_grosze END), 0) AS total,
            COALESCE(SUM(CASE WHEN t.status = 'SETTLED' AND (
              EXISTS (
                SELECT 1 FROM settled_transactions o
                WHERE o.wallet_id = t.wallet_id AND o.tx_seq = t.tx_seq AND o.tx_hash <> t.tx_hash
              )
              OR EXISTS (
                SELECT 1 FROM detected_forks f
                WHERE f.receipt_a_b64url = t.raw_envelope_b64url OR f.receipt_b_b64url = t.raw_envelope_b64url
              )
            ) THEN t.amount_grosze END), 0) AS fund_guaranteed,
            SUM(t.status = 'REJECTED_OFFLINE') AS rejected_count
     FROM settled_transactions t GROUP BY t.merchant_id`,
  );
  const qForks = db.prepare(
    `SELECT f.id, f.wallet_id, f.conflicting_seq, f.merchant_a, f.merchant_b, f.receipt_a_b64url, f.receipt_b_b64url,
            c.display_name, c.bank_account_id, COALESCE(tb.amount_grosze, 0) AS amount_b
     FROM detected_forks f
     LEFT JOIN settled_transactions tb ON tb.raw_envelope_b64url = f.receipt_b_b64url
     LEFT JOIN active_leases l ON l.wallet_id = f.wallet_id
     LEFT JOIN citizens c ON c.pesel_hash = COALESCE(f.pesel_hash, l.pesel_hash)
     ORDER BY f.id DESC`,
  );
  const qRxClones = db.prepare(
    "SELECT rx_nullifier, merchant_a, merchant_b FROM detected_rx_clones ORDER BY detected_at_sec DESC",
  );
  const qConsumption = db.prepare(
    `SELECT district_id, category, COUNT(*) AS tx_count, COALESCE(SUM(amount_grosze), 0) AS total
     FROM settled_transactions WHERE status = 'SETTLED'
     GROUP BY district_id, category ORDER BY district_id, category`,
  );
  const qFlows = db.prepare(
    "SELECT from_district, to_district, crossing_count FROM district_flows ORDER BY crossing_count DESC",
  );

  const merchantName = (id: number) => ctx.directory.get(id)?.name ?? `Punkt #${id}`;

  app.get("/api/dashboard/telemetry", async (): Promise<TelemetryDashboardResponse> => {
    const settledByMerchant = new Map(
      (
        qSettlements.all() as Array<{
          merchant_id: number;
          tx_count: number;
          total: number;
          fund_guaranteed: number;
          rejected_count: number;
        }>
      ).map((r) => [Number(r.merchant_id), r]),
    );

    return {
      // Wszystkie punkty z katalogu (także bez transakcji) — sztab widzi, które sklepy milczą.
      settlements: [...ctx.directory.values()].map((m) => ({
        merchantId: m.merchantId,
        merchantName: m.name,
        districtName: m.districtName,
        txCount: Number(settledByMerchant.get(m.merchantId)?.tx_count ?? 0),
        totalGrosze: Number(settledByMerchant.get(m.merchantId)?.total ?? 0),
        fundGuaranteedGrosze: Number(settledByMerchant.get(m.merchantId)?.fund_guaranteed ?? 0),
        rejectedTxCount: Number(settledByMerchant.get(m.merchantId)?.rejected_count ?? 0),
      })),
      detectedForks: (
        qForks.all() as Array<{
          id: number;
          wallet_id: string;
          conflicting_seq: number;
          merchant_a: number;
          merchant_b: number;
          receipt_a_b64url: string;
          receipt_b_b64url: string;
          display_name: string | null;
          bank_account_id: string | null;
          amount_b: number;
        }>
      ).map((f) => ({
        id: Number(f.id),
        walletId: f.wallet_id,
        amountGrosze: Number(f.amount_b),
        displayName: f.display_name ?? "Nieznany portfel",
        bankAccountId: f.bank_account_id ?? "—",
        conflictingSeq: Number(f.conflicting_seq),
        merchantA: merchantName(Number(f.merchant_a)),
        merchantB: merchantName(Number(f.merchant_b)),
        receiptAB64Url: f.receipt_a_b64url,
        receiptBB64Url: f.receipt_b_b64url,
      })),
      rxClones: (qRxClones.all() as Array<{ rx_nullifier: string; merchant_a: number; merchant_b: number }>).map(
        (c) => ({
          rxNullifierHex: c.rx_nullifier,
          merchantA: merchantName(Number(c.merchant_a)),
          merchantB: merchantName(Number(c.merchant_b)),
        }),
      ),
      districtConsumption: (
        qConsumption.all() as Array<{ district_id: number; category: number; tx_count: number; total: number }>
      ).map((r) => ({
        districtId: Number(r.district_id),
        districtName: districtName(Number(r.district_id)),
        category: Number(r.category),
        txCount: Number(r.tx_count),
        totalGrosze: Number(r.total),
      })),
      districtFlows: (
        qFlows.all() as Array<{ from_district: number; to_district: number; crossing_count: number }>
      ).map((f) => ({
        fromDistrict: districtName(Number(f.from_district)),
        toDistrict: districtName(Number(f.to_district)),
        crossingCount: Number(f.crossing_count),
      })),
    };
  });
}
