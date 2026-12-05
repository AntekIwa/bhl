// Dostęp sztabu: /api/dashboard/* i /api/admin/* wymagają nagłówka `Authorization: Bearer <token sztabu>`.
// Token ustawia operator Centrali (MTARCZA_STAFF_TOKEN). W produkcji: SSO pracownika z rolą „sztab”.
import { createHash, timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";

const PROTECTED_PREFIXES = ["/api/dashboard/", "/api/admin/"];

/** Domyślny token tylko dla trybu deweloperskiego i demo (index.ts odmawia startu z nim w produkcji). */
export const DEV_STAFF_TOKEN = "sztab-demo";

const digest = (s: string) => createHash("sha256").update(s).digest();

export function registerStaffAuth(app: FastifyInstance, staffToken: string): void {
  if (!staffToken) throw new Error("Pusty token sztabu");
  const expected = digest(staffToken);

  app.addHook("onRequest", async (req, reply) => {
    const path = req.url.split("?", 1)[0]!;
    if (!PROTECTED_PREFIXES.some((p) => path.startsWith(p))) return;

    const header = req.headers.authorization ?? "";
    const token = header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
    // Porównanie skrótów stałej długości w stałym czasie: nie zdradza długości ani prefiksu tokenu.
    if (!token || !timingSafeEqual(digest(token), expected)) {
      return reply
        .code(401)
        .header("www-authenticate", 'Bearer realm="mtarcza-sztab"')
        .send({ code: "UNAUTHORIZED", error: "UNAUTHORIZED", message: "Wymagane logowanie sztabu" });
    }
  });
}
