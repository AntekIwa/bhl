// Centrala mTarczy: Fastify + node:sqlite na porcie 3001 (Vite proxy /api -> http://localhost:3001).
import { SERVER_PORT } from "@mtarcza/core";
import { buildApp } from "./app.js";

const dbPath = process.env.MTARCZA_DB ?? "mtarcza.sqlite";
const port = Number(process.env.PORT ?? SERVER_PORT);

const { app } = await buildApp({ dbPath, logger: true });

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
