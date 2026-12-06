// GET /api/dashboard/telemetry — obraz sytuacji dla sztabu kryzysowego (dostęp tylko z tokenem sztabu, auth.ts):
// rozliczenia punktów, alerty podwójnego wydania z kontem do windykacji, klony e-Recept, zużycie i przepływy dzielnic.
import type { FastifyInstance } from "fastify";
import { DEMO_DISTRICTS, type TelemetryDashboardResponse } from "@mtarcza/core";
import type { AppContext } from "../context.js";

const districtName = (id: number) => DEMO_DISTRICTS.find((d) => d.districtId === id)?.name ?? `Dzielnica ${id}`;

export function registerTelemetryRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { db } = ctx;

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
