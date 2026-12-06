// Katalog i aktywacja terminali.
//   GET  /api/merchants/directory                    katalog kluczy publicznych AKTYWOWANYCH terminali (publiczny)
//   POST /api/merchants/enroll                       aktywacja: jednorazowy kod + klucz publiczny z urządzenia
//   POST /api/admin/merchants/:id/activation-code    sztab wydaje kod (Bearer, patrz auth.ts)
//   GET  /api/admin/merchants                        sztab: stan aktywacji punktów (Bearer)
//
// Klucz prywatny terminala powstaje na telefonie (Web Crypto, extractable: false) i nigdy go nie opuszcza.
// Centrala zna tylko klucz publiczny, więc podpisać paragon lub paczkę /api/sync może wyłącznie
// telefon aktywowany kodem ze sztabu.
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { FastifyInstance } from "fastify";
import {
  ACTIVATION_CODE_ALPHABET,
  ACTIVATION_CODE_LENGTH,
  CA_PUBKEY_B64URL,
  ErrorCode,
  formatActivationCode,
  fromBase64Url,
  importRawPubKey,
  normalizeActivationCode,
  type ActivationCodeResponse,
  type AdminMerchantsResponse,
  type BatchActivationCodesRequest,
  type BatchActivationCodesResponse,
  type DemoMerchant,
  type DemoResetRequest,
  type DemoResetResponse,
  type EnrollMerchantRequest,
  type EnrollMerchantResponse,
  type MerchantDirectoryEntry,
  type MerchantDirectoryResponse,
} from "@mtarcza/core";
import { inTransaction } from "../db/schema.js";
import { errorBody, type AppContext } from "../context.js";

/** Kod ważny dobę: sztab może przygotować kody dla punktów przed blackoutem / przed demo. */
export const ACTIVATION_CODE_TTL_SEC = 24 * 3600;
/** Po tylu błędnych próbach kod punktu jest unieważniany (ochrona przed zgadywaniem). */
export const ACTIVATION_MAX_FAILED_ATTEMPTS = 5;

interface KeyRow {
  merchant_id: number;
  pubkey_b64url: string;
  enrolled_at_sec: number;
}

interface CodeRow {
  code_hash: string;
  expires_at_sec: number;
  failed_attempts: number;
}

const hashCode = (normalized: string) => createHash("sha256").update(`MTARCZA_ACTIVATION:${normalized}`).digest();

function generateActivationCode(): string {
  let code = "";
  for (let i = 0; i < ACTIVATION_CODE_LENGTH; i++)
    code += ACTIVATION_CODE_ALPHABET[randomInt(ACTIVATION_CODE_ALPHABET.length)];
  return code;
}

/** Katalog aktywowanych terminali: metadane z seeda + klucz publiczny z bazy. */
export function listEnrolledMerchants(
  db: DatabaseSync,
  directory: ReadonlyMap<number, DemoMerchant>,
): MerchantDirectoryEntry[] {
  const rows = db
    .prepare("SELECT merchant_id, pubkey_b64url, enrolled_at_sec FROM merchant_keys ORDER BY merchant_id")
    .all() as unknown as KeyRow[];
  return rows.flatMap((r) => {
    const meta = directory.get(r.merchant_id);
    return meta ? [{ ...meta, pubkeyB64Url: r.pubkey_b64url }] : [];
  });
}

export function registerMerchantRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { db } = ctx;
  const findCode = db.prepare(
    "SELECT code_hash, expires_at_sec, failed_attempts FROM merchant_activation_codes WHERE merchant_id = ?",
  );
  const deleteCode = db.prepare("DELETE FROM merchant_activation_codes WHERE merchant_id = ?");
  const failCode = db.prepare(
    "UPDATE merchant_activation_codes SET failed_attempts = failed_attempts + 1 WHERE merchant_id = ?",
  );
  const upsertCode = db.prepare(
    `INSERT INTO merchant_activation_codes (merchant_id, code_hash, expires_at_sec, failed_attempts) VALUES (?, ?, ?, 0)
     ON CONFLICT (merchant_id) DO UPDATE SET code_hash = excluded.code_hash, expires_at_sec = excluded.expires_at_sec, failed_attempts = 0`,
  );
  const upsertKey = db.prepare(
    `INSERT INTO merchant_keys (merchant_id, pubkey_b64url, enrolled_at_sec) VALUES (?, ?, ?)
     ON CONFLICT (merchant_id) DO UPDATE SET pubkey_b64url = excluded.pubkey_b64url, enrolled_at_sec = excluded.enrolled_at_sec`,
  );
  const allKeys = db.prepare("SELECT merchant_id, pubkey_b64url, enrolled_at_sec FROM merchant_keys");
  const allCodes = db.prepare(
    "SELECT merchant_id, expires_at_sec FROM merchant_activation_codes WHERE expires_at_sec > ?",
  );

  app.get("/api/merchants/directory", async (): Promise<MerchantDirectoryResponse> => ({
    // Informacyjnie: klienci i tak używają klucza CA przypiętego w bundlu, nie tego z sieci.
    caPubkeyB64Url: CA_PUBKEY_B64URL,
    merchants: listEnrolledMerchants(db, ctx.directory),
  }));

  app.post<{ Body: EnrollMerchantRequest }>("/api/merchants/enroll", async (req, reply) => {
    const { merchantId, activationCode, pubkeyB64Url } = (req.body ?? {}) as Partial<EnrollMerchantRequest>;
    if (!Number.isInteger(merchantId) || typeof activationCode !== "string" || typeof pubkeyB64Url !== "string") {
      return reply
        .code(400)
        .send(errorBody(ErrorCode.MALFORMED_FRAME, "Wymagane: merchantId, activationCode, pubkeyB64Url"));
    }
    const meta = ctx.directory.get(merchantId!);
    if (!meta) return reply.code(404).send(errorBody(ErrorCode.MERCHANT_UNKNOWN, `Nieznany punkt ${merchantId}`));
    try {
      await importRawPubKey(fromBase64Url(pubkeyB64Url));
    } catch {
      return reply.code(400).send(errorBody(ErrorCode.MALFORMED_FRAME, "Niepoprawny klucz publiczny P-256"));
    }

    const now = ctx.now();
    const outcome = inTransaction(db, (): "ok" | "invalid" => {
      const row = findCode.get(meta.merchantId) as CodeRow | undefined;
      if (!row) return "invalid";
      if (row.expires_at_sec <= now) {
        deleteCode.run(meta.merchantId);
        return "invalid";
      }
      const given = hashCode(normalizeActivationCode(activationCode));
      if (!timingSafeEqual(given, Buffer.from(row.code_hash, "hex"))) {
        if (row.failed_attempts + 1 >= ACTIVATION_MAX_FAILED_ATTEMPTS) deleteCode.run(meta.merchantId);
        else failCode.run(meta.merchantId);
        return "invalid";
      }
      deleteCode.run(meta.merchantId); // kod jednorazowy
      upsertKey.run(meta.merchantId, pubkeyB64Url, now);
      return "ok";
    });
    if (outcome === "invalid") {
      return reply
        .code(403)
        .send(errorBody("INVALID_ACTIVATION_CODE", "Nieprawidłowy, wykorzystany lub wygasły kod aktywacyjny"));
    }

    await ctx.reloadTrust();
    const res: EnrollMerchantResponse = { merchant: { ...meta, pubkeyB64Url }, enrolledAtSec: now };
    return res;
  });

  app.post<{ Params: { merchantId: string } }>(
    "/api/admin/merchants/:merchantId/activation-code",
    async (req, reply) => {
      const meta = ctx.directory.get(Number(req.params.merchantId));
      if (!meta)
        return reply.code(404).send(errorBody(ErrorCode.MERCHANT_UNKNOWN, `Nieznany punkt ${req.params.merchantId}`));
      const code = generateActivationCode();
      const expiresAtSec = ctx.now() + ACTIVATION_CODE_TTL_SEC;
      upsertCode.run(meta.merchantId, hashCode(code).toString("hex"), expiresAtSec);
      const res: ActivationCodeResponse = {
        merchantId: meta.merchantId,
        activationCode: formatActivationCode(code),
        expiresAtSec,
      };
      return res;
    },
  );

  app.get("/api/admin/merchants", async (): Promise<AdminMerchantsResponse> => {
    const keys = new Map((allKeys.all() as unknown as KeyRow[]).map((r) => [r.merchant_id, r.enrolled_at_sec]));
    const codes = new Map(
      (allCodes.all(ctx.now()) as unknown as Array<{ merchant_id: number; expires_at_sec: number }>).map((r) => [
        r.merchant_id,
        r.expires_at_sec,
      ]),
    );
    return {
      merchants: [...ctx.directory.values()].map((m) => ({
        merchantId: m.merchantId,
        name: m.name,
        districtName: m.districtName,
        merchantType: m.merchantType,
        enrolledAtSec: keys.get(m.merchantId) ?? null,
        activationCodeExpiresAtSec: codes.get(m.merchantId) ?? null,
      })),
    };
  });

  app.post<{ Body: BatchActivationCodesRequest }>("/api/admin/merchants/activation-codes/batch", async (req, reply) => {
    const { merchantIds, onlyUnenrolled = true } = (req.body ?? {}) as Partial<BatchActivationCodesRequest>;
    const targets: DemoMerchant[] = [];
    if (Array.isArray(merchantIds) && merchantIds.length > 0) {
      for (const id of merchantIds) {
        const meta = ctx.directory.get(Number(id));
        if (!meta) return reply.code(404).send(errorBody(ErrorCode.MERCHANT_UNKNOWN, `Nieznany punkt ${id}`));
        targets.push(meta);
      }
    } else {
      targets.push(...ctx.directory.values());
    }

    const enrolledIds = new Set((allKeys.all() as unknown as KeyRow[]).map((r) => r.merchant_id));
    const filtered = onlyUnenrolled ? targets.filter((m) => !enrolledIds.has(m.merchantId)) : targets;
    const expiresAtSec = ctx.now() + ACTIVATION_CODE_TTL_SEC;
    const codes: ActivationCodeResponse[] = inTransaction(db, () =>
      filtered.map((meta) => {
        const code = generateActivationCode();
        upsertCode.run(meta.merchantId, hashCode(code).toString("hex"), expiresAtSec);
        return { merchantId: meta.merchantId, activationCode: formatActivationCode(code), expiresAtSec };
      }),
    );
    const res: BatchActivationCodesResponse = { codes };
    return res;
  });

  app.post<{ Body: DemoResetRequest }>("/api/admin/demo/reset", async (req, reply) => {
    if (process.env.NODE_ENV === "production") {
      return reply.code(403).send(errorBody("FORBIDDEN", "Reset demo wyłączony w produkcji"));
    }
    const { resetMerchants = false } = (req.body ?? {}) as Partial<DemoResetRequest>;
    const now = ctx.now();
    inTransaction(db, () => {
      db.exec(`
        DELETE FROM settled_transactions;
        DELETE FROM detected_forks;
        DELETE FROM detected_rx_clones;
        DELETE FROM sync_uploads;
        DELETE FROM district_flows;
        DELETE FROM active_leases;
      `);
      if (resetMerchants) {
        db.exec(`
          DELETE FROM merchant_keys;
          DELETE FROM merchant_activation_codes;
        `);
      }
    });
    if (resetMerchants) {
      await ctx.reloadTrust();
    }
    const res: DemoResetResponse = { ok: true, resetMerchants: Boolean(resetMerchants), resetAtSec: now };
    return res;
  });
}
