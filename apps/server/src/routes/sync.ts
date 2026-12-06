// POST /api/sync — rozliczenie paragonów offline, wykrywanie forków i klonów e-Recept, przepływy dzielnic.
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
  ErrorCode,
  ProductCategory,
  envelopeToB64Url,
  openPaymentReceipt,
  openSyncUpload,
  type OpenedReceipt,
  type SyncResponse,
} from "@mtarcza/core";
import { inTransaction } from "../db/schema.js";
import { errorBody, type AppContext } from "../context.js";
import { createConflictDetector } from "../settlement/conflicts.js";

interface VerifiedReceipt {
  receipt: OpenedReceipt;
  rawB64Url: string;
}

/**
 * Czy rozpakowany paragon (podpisy już sprawdzone) może być rozliczony przez ten terminal: własny paragon,
 * w limitach certyfikatu, e-Recepta tylko z nullifierem i tylko w aptece, wystawiony przed wygaśnięciem certyfikatu.
 */
function isSettleable(r: OpenedReceipt, merchantId: number, isPharmacy: boolean): boolean {
  if (r.merchantId !== merchantId) return false; // terminal rozlicza wyłącznie własne paragony
  if (r.amountGrosze > r.maxTxGrosze) return false;
  if (r.cumulativeSpentGrosze > r.maxTotalGrosze || r.cumulativeSpentGrosze < r.amountGrosze) return false;
  if (r.category === ProductCategory.CATEGORY_PRESCRIPTION && (!r.rxNullifierHex || !isPharmacy)) return false;
  if (r.merchantTimestampSec > 0 && r.merchantTimestampSec >= r.certValidUntilSec) return false;
  return true;
}

export function registerSyncRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { db } = ctx;
  const conflicts = createConflictDetector(db);

  const insertTx = db.prepare(
    `INSERT OR IGNORE INTO settled_transactions
       (tx_hash, wallet_id, merchant_id, district_id, amount_grosze, cumulative_spent_grosze, category,
        tx_seq, prev_tx_hash, rx_nullifier, status, raw_envelope_b64url, merchant_timestamp_sec, synced_at_sec)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      if (!opened.ok || !isSettleable(opened.value, merchantId, isPharmacy)) {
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
        const rxNullifier =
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
          rxNullifier,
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

        const settled = { receipt: r, rawB64Url, merchantId, rxNullifier };
        const clone = conflicts.checkRxClone(settled, now);
        if (clone.newAlert) res.newRxClonesDetected++;
        if (conflicts.checkFork(settled, clone.isClone, now)) res.newForksDetected++;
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
}
