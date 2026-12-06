// Runtime E2E: uruchamia prawdziwy backend (@mtarcza/server z tymczasową bazą SQLite)
// oraz serwer produkcyjnego bundla PWA (apps/pwa/dist z Service Workerem i proxy /api -> backend),
// a także wykrywa lokalną przeglądarkę Chromium (Chrome / Edge) dla Playwright.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser } from "playwright-core";
import type { FastifyInstance } from "fastify";
import { DEV_STAFF_TOKEN } from "../../../apps/server/src/auth.js";
import { buildApp } from "../../../apps/server/src/app.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "../../..");
export const PWA_DIST_DIR = path.join(REPO_ROOT, "apps/pwa/dist");

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".map": "application/json; charset=utf-8",
};

export function findSystemBrowserExecutable(): string {
  if (process.env.PLAYWRIGHT_EXECUTABLE_PATH && existsSync(process.env.PLAYWRIGHT_EXECUTABLE_PATH)) {
    return process.env.PLAYWRIGHT_EXECUTABLE_PATH;
  }
  const candidates =
    process.platform === "win32"
      ? [
          "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
          path.join(process.env.LOCALAPPDATA ?? "", "Google\\Chrome\\Application\\chrome.exe"),
          "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
          "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
        ]
      : process.platform === "darwin"
        ? [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
          ]
        : [
            "/usr/bin/google-chrome",
            "/usr/bin/google-chrome-stable",
            "/usr/bin/chromium",
            "/usr/bin/chromium-browser",
          ];

  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) return candidate;
  }

  // Fallback: przeglądarka pobrana przez Playwright (~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome)
  const pwCacheDir = path.join(os.homedir(), ".cache/ms-playwright");
  if (existsSync(pwCacheDir)) {
    for (const entry of readdirSync(pwCacheDir).sort().reverse()) {
      if (!entry.startsWith("chromium-")) continue;
      for (const sub of ["chrome-linux64/chrome", "chrome-linux/chrome"]) {
        const candidate = path.join(pwCacheDir, entry, sub);
        if (existsSync(candidate)) return candidate;
      }
    }
  }

  const pwDefault = chromium.executablePath();
  if (pwDefault && existsSync(pwDefault)) return pwDefault;

  throw new Error(
    "Nie znaleziono przeglądarki Chrome/Edge/Chromium. Ustaw zmienną PLAYWRIGHT_EXECUTABLE_PATH lub zainstaluj Chrome.",
  );
}

/** Serwer HTTP dla apps/pwa/dist z proxy /api -> backend oraz SPA fallback na /index.html. */
export async function startPwaProxyServer(apiBaseUrl: string, host = "127.0.0.1", port = 0): Promise<{
  server: http.Server;
  url: string;
  port: number;
}> {
  if (!existsSync(path.join(PWA_DIST_DIR, "index.html"))) {
    throw new Error(`Brak zbudowanego bundla PWA w ${PWA_DIST_DIR}. Uruchom najpierw: npm run build`);
  }

  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url ?? "/", `http://${req.headers.host ?? "127.0.0.1"}`);

      // Reverse proxy dla /api/* -> Fastify backend
      if (reqUrl.pathname.startsWith("/api/")) {
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
        const headers: Record<string, string> = {};
        if (req.headers["content-type"]) headers["content-type"] = String(req.headers["content-type"]);
        if (req.headers.accept) headers.accept = String(req.headers.accept);
        if (req.headers.authorization) headers.authorization = String(req.headers.authorization);

        const upstream = await fetch(`${apiBaseUrl}${reqUrl.pathname}${reqUrl.search}`, {
          method: req.method,
          headers,
          body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
        });
        const respBuf = Buffer.from(await upstream.arrayBuffer());
        const outHeaders: Record<string, string> = {};
        const ct = upstream.headers.get("content-type");
        if (ct) outHeaders["content-type"] = ct;
        outHeaders["cache-control"] = "no-store";
        res.writeHead(upstream.status, outHeaders);
        res.end(respBuf);
        return;
      }

      // Statyczne pliki z apps/pwa/dist + SPA fallback (jak vite-plugin-pwa navigateFallback)
      const relPath = reqUrl.pathname === "/" ? "index.html" : reqUrl.pathname.replace(/^\/+/, "");
      const safePath = path.resolve(PWA_DIST_DIR, relPath);
      const insideDist = safePath.startsWith(PWA_DIST_DIR);
      let filePath = insideDist && existsSync(safePath) && statSync(safePath).isFile()
        ? safePath
        : path.join(PWA_DIST_DIR, "index.html");

      // Jeśli żądany był konkretny plik zasobu (np. .js/.css) i nie istnieje -> 404 zamiast index.html
      if (filePath.endsWith("index.html") && path.extname(relPath) !== "" && relPath !== "index.html") {
        res.writeHead(404);
        res.end("Not Found");
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const mime = MIME_TYPES[ext] ?? "application/octet-stream";
      const data = readFileSync(filePath);
      res.writeHead(200, {
        "content-type": mime,
        // sw.js nie powinien być agresywnie cache'owany między uruchomieniami testów
        "cache-control": path.basename(filePath) === "sw.js" ? "no-cache" : "public, max-age=0",
      });
      res.end(data);
    } catch (err) {
      res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
      res.end(err instanceof Error ? err.message : String(err));
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => resolve());
  });

  const addr = server.address() as AddressInfo;
  return { server, url: `http://${host}:${addr.port}`, port: addr.port };
}

export interface E2eRuntime {
  baseUrl: string;
  apiUrl: string;
  staffToken: string;
  browser: Browser;
  close(): Promise<void>;
}

export async function startE2eRuntime(): Promise<E2eRuntime> {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "mtarcza-e2e-"));
  const dbPath = path.join(tmpDir, "centrala.sqlite");

  const { app } = await buildApp({ dbPath, logger: false, staffToken: DEV_STAFF_TOKEN });
  await app.listen({ host: "127.0.0.1", port: 0 });
  const apiAddr = app.server.address() as AddressInfo;
  const apiUrl = `http://127.0.0.1:${apiAddr.port}`;

  const pwa = await startPwaProxyServer(apiUrl, "127.0.0.1", 0);
  const executablePath = findSystemBrowserExecutable();
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-gpu",
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
    ],
  });

  return {
    baseUrl: pwa.url,
    apiUrl,
    staffToken: DEV_STAFF_TOKEN,
    browser,
    async close() {
      await browser.close().catch(() => {});
      await new Promise<void>((resolve) => pwa.server.close(() => resolve()));
      await (app as FastifyInstance).close().catch(() => {});
      rmSync(tmpDir, { recursive: true, force: true });
    },
  };
}
