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
    // Decyzję podejmujemy na podstawie WZORCA trasy dopasowanej przez router (np. "/api/admin/merchants/:merchantId/..."),
    // a nie surowego req.url: router dekoduje %xx przed dopasowaniem, więc "/api/%61dmin/..." trafia do trasy admina,
    // choć tekstowo nie zaczyna się od "/api/admin/". Surowa ścieżka zostaje jako dodatkowy warunek, żeby nieistniejące
    // ścieżki pod prefiksami sztabu nadal dawały 401 (nie zdradzają, które trasy istnieją).
    const routePattern = req.routeOptions.url ?? "";
    const rawPath = req.url.split("?", 1)[0]!;
    const isProtected = (p: string) => PROTECTED_PREFIXES.some((prefix) => p.startsWith(prefix));
    if (!isProtected(routePattern) && !isProtected(rawPath)) return;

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
