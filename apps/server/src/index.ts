// Centrala mTarczy: Fastify + node:sqlite na porcie 3001 (Vite proxy /api -> http://localhost:3001).
import { SERVER_PORT } from "@mtarcza/core";
import { buildApp } from "./app.js";
import { DEV_STAFF_TOKEN } from "./auth.js";

const dbPath = process.env.MTARCZA_DB ?? "mtarcza.sqlite";
const port = Number(process.env.PORT ?? SERVER_PORT);

const envToken = process.env.MTARCZA_STAFF_TOKEN?.trim();
if (!envToken && process.env.NODE_ENV === "production") {
  console.error("Brak MTARCZA_STAFF_TOKEN: w produkcji panel sztabu musi mieć własny token.");
  process.exit(1);
}
const staffToken = envToken || DEV_STAFF_TOKEN;

const { app } = await buildApp({ dbPath, logger: true, staffToken });
if (!envToken) app.log.warn(`MTARCZA_STAFF_TOKEN nie ustawiony: token sztabu = "${DEV_STAFF_TOKEN}" (tylko dev/demo)`);

let closing = false;
async function shutdown(signal: string) {
  if (closing) return;
  closing = true;
  app.log.info(`${signal}: zamykam serwer i bazę ${dbPath}`);
  await app.close(); // hook onClose zamyka node:sqlite
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

await app.listen({ port, host: "0.0.0.0" });
