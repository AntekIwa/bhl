// Fabryka aplikacji Centrali — używana przez index.ts i testy (fastify.inject, baza :memory:, sztuczny zegar).
import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { CA_PUBKEY_B64URL, DEMO_MERCHANTS, buildTrustAnchors } from "@mtarcza/core";
import { openDatabase } from "./db/schema.js";
import { loadCertificateAuthority, seedCitizens } from "./crypto/ca.js";
import type { AppContext } from "./context.js";
import { registerStaffAuth } from "./auth.js";
import { registerCertificateRoutes } from "./routes/certificates.js";
import { listEnrolledMerchants, registerMerchantRoutes } from "./routes/merchants.js";
import { registerSyncRoutes } from "./routes/sync.js";
import { registerTelemetryRoutes } from "./routes/telemetry.js";

export interface BuildAppOptions {
  /** Ścieżka pliku SQLite albo ":memory:". */
  dbPath: string;
  /** Zegar w sekundach Unix (testy). */
  now?: () => number;
  logger?: boolean;
  /** Token sztabu dla /api/dashboard/* i /api/admin/* (nagłówek Authorization: Bearer). */
  staffToken: string;
  /** Wywoływane dla każdej rejestrowanej trasy (testy: sprawdzenie, że wszystkie trasy sztabu są chronione). */
  onRoute?: (route: { method: string; url: string }) => void;
}

export async function buildApp(opts: BuildAppOptions): Promise<{ app: FastifyInstance; ctx: AppContext }> {
  const db = openDatabase(opts.dbPath);
  const ca = await loadCertificateAuthority(db);
  seedCitizens(db);

  const directory = new Map(DEMO_MERCHANTS.map((m) => [m.merchantId, m]));
  const loadTrust = () => buildTrustAnchors(CA_PUBKEY_B64URL, listEnrolledMerchants(db, directory));
  const ctx: AppContext = {
    db,
    ca,
    trust: await loadTrust(),
    directory,
    reloadTrust: async () => {
      ctx.trust = await loadTrust();
    },
    now: opts.now ?? (() => Math.floor(Date.now() / 1000)),
  };

  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 4 * 1024 * 1024 });
  await app.register(cors, { origin: true });
  app.addContentTypeParser("application/octet-stream", { parseAs: "buffer" }, (_req, body, done) => {
    done(null, body);
  });

  if (opts.onRoute) {
    const report = opts.onRoute;
    app.addHook("onRoute", (r) => {
      for (const method of [r.method].flat()) report({ method, url: r.url });
    });
  }
  registerStaffAuth(app, opts.staffToken);
  app.get("/api/health", async () => ({ ok: true, nowSec: ctx.now() }));
  registerCertificateRoutes(app, ctx);
  registerMerchantRoutes(app, ctx);
  registerSyncRoutes(app, ctx);
  registerTelemetryRoutes(app, ctx);

  app.addHook("onClose", async () => {
    db.close();
  });

  return { app, ctx };
}
