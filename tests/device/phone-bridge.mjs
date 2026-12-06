#!/usr/bin/env node
// Most testowy dla fizycznego telefonu (USB ADB reverse lub LAN/HTTPS) + interaktywna konsola /__device-test.
//
// Użycie:
//   npm run test:device                       # uruchamia serwer + PWA + konsolę /__device-test (port 4173 / API 3001)
//   npm run test:device -- --port=4173        # własny port PWA
//   npm run test:device -- --self-test        # automatyczny test mostu (wykorzystywany w verify-all.mjs / /goal)

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";

import {
  CA_PUBKEY_B64URL,
  DEMO_CITIZENS,
  DEMO_MERCHANTS,
  GOSSIP_BATCH_MAX_RAW_BYTES,
  ProductCategory,
  QR_FRAME_MAX_RAW_BYTES,
  buildSyncUpload,
  buildTrustAnchors,
  clientParseRequest,
  clientProcessRequestAndSign,
  createClientWalletState,
  createTerminalState,
  decodeQrFrame,
  encodeEnvelope,
  exportRawPubKey,
  flowCountsToEdges,
  fromBase64Url,
  generateDeviceKeyPair,
  merchantCreateRequest,
  merchantVerifyAndCommit,
  toBase64Url,
} from "../../packages/core/dist/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const PWA_DIST_DIR = path.join(REPO_ROOT, "apps/pwa/dist");
const SERVER_DIST_ENTRY = path.join(REPO_ROOT, "apps/server/dist/index.js");

const args = new Map(
  process.argv.slice(2).map((arg) => {
    const [k, v] = arg.replace(/^--/, "").split("=");
    return [k, v ?? "true"];
  }),
);

const SELF_TEST = args.get("self-test") === "true";
const PWA_PORT = SELF_TEST ? 0 : Number(args.get("port") ?? 4173);
const API_PORT = SELF_TEST ? 0 : Number(args.get("api-port") ?? 3001);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

function detectLanIps() {
  const ips = [];
  for (const entries of Object.values(os.networkInterfaces())) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === "IPv4" && !info.internal) ips.push(info.address);
    }
  }
  return ips;
}

function trySetupAdbReverse(pwaPort, apiPort) {
  try {
    const out = execFileSync("adb", ["devices"], { encoding: "utf8", timeout: 4000 });
    const devices = out
      .split(/\r?\n/)
      .slice(1)
      .map((line) => line.trim())
      .filter((line) => /\tdevice$/.test(line))
      .map((line) => line.split("\t")[0]);

    if (devices.length === 0) {
      return { adbAvailable: true, devices: [], reversed: false };
    }
    for (const serial of devices) {
      execFileSync("adb", ["-s", serial, "reverse", `tcp:${pwaPort}`, `tcp:${pwaPort}`], { timeout: 4000 });
      execFileSync("adb", ["-s", serial, "reverse", `tcp:${apiPort}`, `tcp:${apiPort}`], { timeout: 4000 });
    }
    return { adbAvailable: true, devices, reversed: true };
  } catch {
    return { adbAvailable: false, devices: [], reversed: false };
  }
}

function checkQr2SpecInvariants(qrText, commit, merchantType) {
  const checks = [];
  const rawFrameBytes = fromBase64Url(qrText.slice(4));
  checks.push({
    name: `QrFrame <= ${QR_FRAME_MAX_RAW_BYTES} B`,
    pass: rawFrameBytes.length <= QR_FRAME_MAX_RAW_BYTES,
    detail: `${rawFrameBytes.length} B`,
  });

  const frame = decodeQrFrame(qrText);
  if (frame.gossip) {
    const gossipBytes = encodeEnvelope(frame.gossip);
    const gossipUtf8 = Buffer.from(gossipBytes).toString("utf8");
    checks.push({
      name: `GossipBatch <= ${GOSSIP_BATCH_MAX_RAW_BYTES} B`,
      pass: gossipBytes.length <= GOSSIP_BATCH_MAX_RAW_BYTES,
      detail: `${gossipBytes.length} B`,
    });
    const noMedLeak = !gossipUtf8.includes("Insulina") && !gossipUtf8.includes("RX-INS-2026-001");
    checks.push({
      name: "Zero wycieku danych medycznych w GossipBatch",
      pass: noMedLeak,
      detail: noMedLeak ? "OK" : "WYKRYTO WYCIEK",
    });
  }

  const rawUtf8 = Buffer.from(rawFrameBytes).toString("utf8");
  const leakedPii = DEMO_CITIZENS.slice(0, 3).some(
    (c) => rawUtf8.includes(c.peselHash) || rawUtf8.includes(c.bankAccountId),
  );
  checks.push({
    name: "Zero wycieku PESEL/bankAccountId w QR #2",
    pass: !leakedPii,
    detail: leakedPii ? "WYKRYTO WYCIEK PII" : "OK",
  });

  if (merchantType !== "PHARMACY" && commit.ok) {
    checks.push({
      name: "Brak drugLabel w punkcie niebędącym apteką",
      pass: commit.drugLabel === undefined,
      detail: commit.drugLabel ?? "OK",
    });
  }

  return checks;
}

const SCENARIOS = [
  {
    id: "cuj1_klos_45",
    label: "CUJ 1: Sklep Spożywczy Kłos · 45 PLN (Żywność)",
    merchantId: 2,
    amountGrosze: 4500,
    category: ProductCategory.CATEGORY_FOOD,
  },
  {
    id: "cuj2_apteka_centrum_rx",
    label: "CUJ 2: Apteka Centrum · e-Recepta (0 PLN)",
    merchantId: 1,
    amountGrosze: 0,
    category: ProductCategory.CATEGORY_PRESCRIPTION,
  },
  {
    id: "cuj2_apteka_wola_rx",
    label: "CUJ 2 Atak: Apteka Wola · e-Recepta (0 PLN)",
    merchantId: 4,
    amountGrosze: 0,
    category: ProductCategory.CATEGORY_PRESCRIPTION,
  },
  {
    id: "cuj3_klos_80",
    label: "CUJ 3: Sklep Spożywczy Kłos · 80 PLN (Żywność)",
    merchantId: 2,
    amountGrosze: 8000,
    category: ProductCategory.CATEGORY_FOOD,
  },
  {
    id: "cuj3_rog_80",
    label: "CUJ 3 Atak: Piekarnia Róg · 80 PLN (Żywność)",
    merchantId: 3,
    amountGrosze: 8000,
    category: ProductCategory.CATEGORY_FOOD,
  },
  {
    id: "attack_over_tx",
    label: "Atak limitu: Kłos · 85 PLN (> 80 PLN max_tx)",
    merchantId: 2,
    amountGrosze: 8500,
    category: ProductCategory.CATEGORY_FOOD,
  },
  {
    id: "attack_non_pharmacy_rx",
    label: "Atak roli: Sklep Kłos żąda e-Recepty (niedozwolone)",
    merchantId: 2,
    amountGrosze: 0,
    category: ProductCategory.CATEGORY_PRESCRIPTION,
  },
];

function renderConsoleHtml() {
  const options = SCENARIOS.map((s) => `<option value="${s.id}">${s.label}</option>`).join("");
  return `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>mTarcza — Live Device Test Bridge</title>
<style>
  body { background:#000; color:#fff; font-family:system-ui,sans-serif; max-width:900px; margin:0 auto; padding:20px; }
  .card { background:#0d0d0d; border:2px solid #555; border-radius:12px; padding:16px; margin-bottom:16px; }
  select, textarea, button { font:inherit; padding:10px; border-radius:8px; border:2px solid #fff; background:#000; color:#fff; width:100%; box-sizing:border-box; }
  button { background:#ffd400; color:#000; font-weight:800; border:none; cursor:pointer; margin-top:8px; }
  button.sec { background:#222; color:#fff; border:2px solid #777; }
  .qrbox { background:#fff; padding:12px; border-radius:12px; display:inline-block; margin:12px 0; }
  .ok { color:#00e676; font-weight:700; }
  .fail { color:#ff5252; font-weight:700; }
  pre { white-space:pre-wrap; word-break:break-all; background:#111; padding:10px; border-radius:8px; font-size:0.85rem; }
</style>
</head>
<body>
  <h1>mTarcza — Konsola testowa fizycznego telefonu</h1>
  <div class="card">
    <p>1. Otwórz aplikację mTarcza na telefonie (<a href="/" style="color:#ffd400">/ Klient</a>, <a href="/dashboard" style="color:#ffd400">/dashboard Sztab</a>).</p>
    <p>2. Wybierz scenariusz poniżej i kliknij <strong>Wygeneruj QR #1</strong> — zeskanuj kod kamerą telefonu.</p>
    <label>Scenariusz:<select id="scenario">${options}</select></label>
    <button id="gen">Wygeneruj QR #1 dla telefonu</button>
    <div id="qrWrap" style="display:none;text-align:center;">
      <div id="qrSvg" class="qrbox"></div>
      <p id="qrStats"></p>
      <textarea id="qr1Text" rows="3" readonly></textarea>
    </div>
  </div>
  <div class="card">
    <p>3. Wklej kod <strong>QR #2</strong> z telefonu klienta (albo zeskanuj go czytnikiem) i uruchom automatyczny audyt protokołu:</p>
    <textarea id="qr2Input" rows="4" placeholder="MT1:..."></textarea>
    <button id="verify">Zweryfikuj QR #2 z telefonu</button>
    <button id="sync" class="sec">Synchronizuj terminale z Centralą (/api/sync)</button>
    <div id="result"></div>
  </div>
<script>
let activeMerchantId = 2;
document.getElementById("gen").onclick = async () => {
  const scenarioId = document.getElementById("scenario").value;
  const r = await fetch("/__device-api/request", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({ scenarioId }) });
  const data = await r.json();
  activeMerchantId = data.merchantId;
  document.getElementById("qrWrap").style.display = "block";
  document.getElementById("qrSvg").innerHTML = data.svg;
  document.getElementById("qrStats").textContent = "QrFrame: " + data.frameRawBytes + " B | Gossip: " + data.gossipRecordCount + " wpisów";
  document.getElementById("qr1Text").value = data.qrText;
};
document.getElementById("verify").onclick = async () => {
  const qrText = document.getElementById("qr2Input").value.trim();
  const r = await fetch("/__device-api/verify", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({ merchantId: activeMerchantId, qrText }) });
  const data = await r.json();
  const list = (data.checks || []).map(c => "<li class='" + (c.pass ? "ok" : "fail") + "'>" + (c.pass ? "✓ " : "✕ ") + c.name + " (" + c.detail + ")</li>").join("");
  document.getElementById("result").innerHTML = "<h3>Wynik: " + (data.commit?.ok ? "<span class='ok'>ZAAKCEPTOWANO</span>" : "<span class='fail'>ODRZUCONO: " + (data.commit?.error || data.error) + "</span>") + "</h3><ul>" + list + "</ul><pre>" + JSON.stringify(data.commit, null, 2) + "</pre>";
};
document.getElementById("sync").onclick = async () => {
  const r = await fetch("/__device-api/sync", { method:"POST" });
  const data = await r.json();
  document.getElementById("result").innerHTML = "<h3>Wynik synchronizacji z Centralą</h3><pre>" + JSON.stringify(data, null, 2) + "</pre>";
};
</script>
</body>
</html>`;
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

async function main() {
  if (!existsSync(path.join(PWA_DIST_DIR, "index.html"))) {
    console.error("Brak apps/pwa/dist/index.html — uruchom najpierw: npm run build");
    process.exit(1);
  }
  if (!existsSync(SERVER_DIST_ENTRY)) {
    console.error("Brak apps/server/dist/index.js — uruchom najpierw: npm run build");
    process.exit(1);
  }

  // Dynamiczny import skompilowanego buildApp z apps/server/src/app.ts przez tsx lub z dist?
  // apps/server/dist/index.js uruchamia serwer przy imporcie, więc korzystamy z oddzielnego tymczasowego DB lub importu buildApp
  // Użyjemy fastify bezpośrednio poprzez istniejący buildApp jeśli jest zbudowany, albo odpalimy proces serwera jako dziecko!
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "mtarcza-device-"));
  const dbPath = path.join(tmpDir, "device-bridge.sqlite");

  // Uruchamiamy wbudowany serwer w podprocesie Node (zero zależności od tsx!)
  const { spawn } = await import("node:child_process");
  const chosenApiPort = API_PORT === 0 ? 3100 + Math.floor(Math.random() * 800) : API_PORT;
  const STAFF_TOKEN = process.env.MTARCZA_STAFF_TOKEN?.trim() || "sztab-demo";
  const serverProc = spawn(process.execPath, [SERVER_DIST_ENTRY], {
    env: { ...process.env, PORT: String(chosenApiPort), MTARCZA_DB: dbPath, MTARCZA_STAFF_TOKEN: STAFF_TOKEN },
    stdio: ["ignore", "pipe", "pipe"],
  });

  const apiBaseUrl = `http://127.0.0.1:${chosenApiPort}`;
  // Czekamy aż backend zacznie odpowiadać
  const deadline = Date.now() + 10_000;
  let apiReady = false;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${apiBaseUrl}/api/merchants/directory`);
      if (r.ok) {
        apiReady = true;
        break;
      }
    } catch {
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  if (!apiReady) {
    serverProc.kill();
    rmSync(tmpDir, { recursive: true, force: true });
    throw new Error(`Serwer Centrali nie wystartował na ${apiBaseUrl}`);
  }

  const terminals = new Map();
  for (const m of DEMO_MERCHANTS) {
    const codeRes = await fetch(`${apiBaseUrl}/api/admin/merchants/${m.merchantId}/activation-code`, {
      method: "POST",
      headers: { authorization: `Bearer ${STAFF_TOKEN}` },
    });
    if (!codeRes.ok) throw new Error(`Nie udało się wydać kodu aktywacji dla ${m.merchantId}: HTTP ${codeRes.status}`);
    const { activationCode } = await codeRes.json();

    const kp = await generateDeviceKeyPair(false);
    const pubkeyB64Url = toBase64Url(await exportRawPubKey(kp.publicKey));
    const enrollRes = await fetch(`${apiBaseUrl}/api/merchants/enroll`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ merchantId: m.merchantId, activationCode, pubkeyB64Url }),
    });
    if (!enrollRes.ok) throw new Error(`Nie udało się aktywować punktu ${m.merchantId}: HTTP ${enrollRes.status}`);

    terminals.set(m.merchantId, {
      meta: m,
      ctx: { merchantId: m.merchantId, districtId: m.districtId, privateKey: kp.privateKey },
      state: createTerminalState(m.merchantId, m.districtId),
      log: [],
    });
  }
  const dirRes = await fetch(`${apiBaseUrl}/api/merchants/directory`);
  const dirData = await dirRes.json();
  const trust = await buildTrustAnchors(CA_PUBKEY_B64URL, dirData.merchants);

  const httpServer = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "127.0.0.1"}`);

      // 1. Interaktywna konsola testowa dla fizycznego telefonu
      if (url.pathname === "/__device-test") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(renderConsoleHtml());
        return;
      }

      // 2. Endpointy API konsoli testowej
      if (url.pathname === "/__device-api/request" && req.method === "POST") {
        const body = await readJsonBody(req);
        const scenario = SCENARIOS.find((s) => s.id === body.scenarioId) ?? SCENARIOS[0];
        const term = terminals.get(scenario.merchantId);
        const nowSec = Math.floor(Date.now() / 1000);
        const created = await merchantCreateRequest(
          term.ctx,
          term.state,
          { amountGrosze: scenario.amountGrosze, category: scenario.category },
          nowSec,
          Date.now(),
        );
        term.state = created.nextState;
        const svg = await QRCode.toString(created.qrText, {
          type: "svg",
          errorCorrectionLevel: "L",
          margin: 3,
          width: 320,
        });
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            merchantId: scenario.merchantId,
            qrText: created.qrText,
            frameRawBytes: created.frameRawBytes,
            gossipRecordCount: created.gossipRecordCount,
            svg,
          }),
        );
        return;
      }

      if (url.pathname === "/__device-api/verify" && req.method === "POST") {
        const body = await readJsonBody(req);
        const term = terminals.get(Number(body.merchantId));
        if (!term || typeof body.qrText !== "string") {
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: "Brak merchantId lub qrText" }));
          return;
        }
        const nowSec = Math.floor(Date.now() / 1000);
        const commit = await merchantVerifyAndCommit(term.ctx, term.state, body.qrText, trust, nowSec, Date.now());
        term.state = commit.nextState;
        if (commit.logEntry) term.log.push(commit.logEntry);
        const checks = checkQr2SpecInvariants(body.qrText, commit, term.meta.merchantType);
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: commit.ok && checks.every((c) => c.pass), commit, checks }));
        return;
      }

      if (url.pathname === "/__device-api/sync" && req.method === "POST") {
        const report = {};
        for (const [id, term] of terminals.entries()) {
          const unsynced = term.log.filter((e) => !e.synced);
          if (unsynced.length === 0 && Object.keys(term.state.flowCounts).length === 0) continue;
          const uploadBytes = await buildSyncUpload(
            term.ctx,
            unsynced.map((e) => e.receiptEnvelopeB64Url),
            flowCountsToEdges(term.state.flowCounts),
            unsynced.filter((e) => e.status === "FORK_REJECTED").map((e) => e.txHashHex),
          );
          const syncRes = await fetch(`${apiBaseUrl}/api/sync`, {
            method: "POST",
            headers: { "content-type": "application/octet-stream" },
            body: uploadBytes,
          });
          report[term.meta.name] = await syncRes.json();
          for (const e of unsynced) e.synced = true;
          term.state = { ...term.state, flowCounts: {} };
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(report));
        return;
      }

      // 3. Reverse proxy /api/* -> serwer Centrali
      if (url.pathname.startsWith("/api/")) {
        const chunks = [];
        for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
        const headers = {};
        if (req.headers["content-type"]) headers["content-type"] = String(req.headers["content-type"]);
        if (req.headers.authorization) headers.authorization = String(req.headers.authorization);
        const upstream = await fetch(`${apiBaseUrl}${url.pathname}${url.search}`, {
          method: req.method,
          headers,
          body: req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(chunks),
        });
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.writeHead(upstream.status, {
          "content-type": upstream.headers.get("content-type") ?? "application/json",
          "cache-control": "no-store",
        });
        res.end(buf);
        return;
      }

      // 4. Statyczne zasoby PWA + SPA fallback
      const rel = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
      const candidate = path.resolve(PWA_DIST_DIR, rel);
      const file =
        candidate.startsWith(PWA_DIST_DIR) && existsSync(candidate) && statSync(candidate).isFile()
          ? candidate
          : path.join(PWA_DIST_DIR, "index.html");
      const mime = MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream";
      res.writeHead(200, { "content-type": mime, "cache-control": "no-cache" });
      res.end(readFileSync(file));
    } catch (err) {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
    }
  });

  await new Promise((resolve) => httpServer.listen(PWA_PORT, SELF_TEST ? "127.0.0.1" : "0.0.0.0", resolve));
  const actualPwaPort = httpServer.address().port;
  const localBase = `http://127.0.0.1:${actualPwaPort}`;

  const cleanup = async () => {
    await new Promise((resolve) => httpServer.close(() => resolve()));
    if (serverProc.exitCode === null && !serverProc.killed) {
      await new Promise((resolve) => {
        serverProc.once("exit", () => resolve());
        serverProc.kill();
        setTimeout(() => resolve(), 2000);
      });
    }
    rmSync(tmpDir, { recursive: true, force: true });
  };

  if (SELF_TEST) {
    try {
      // Automatyczny smoke test całego mostu fizycznego telefonu (bez człowieka):
      // 1) GET /__device-test i GET /api/merchants/directory
      const htmlRes = await fetch(`${localBase}/__device-test`);
      if (!htmlRes.ok) throw new Error(`/__device-test HTTP ${htmlRes.status}`);
      const dirRes = await fetch(`${localBase}/api/merchants/directory`);
      if (!dirRes.ok) throw new Error(`/api/merchants/directory HTTP ${dirRes.status}`);

      // 2) Wydajemy certyfikat dla symulowanego telefonu i robimy pełny cykl /__device-api/request -> /verify -> /sync
      const kp = await generateDeviceKeyPair(false);
      const pubRaw = await exportRawPubKey(kp.publicKey);
      const issueRes = await fetch(`${localBase}/api/certificates/issue`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          peselHash: DEMO_CITIZENS[1].peselHash,
          clientPubkeyB64Url: toBase64Url(pubRaw),
        }),
      });
      if (!issueRes.ok) throw new Error(`issue HTTP ${issueRes.status}`);
      const issued = await issueRes.json();
      const walletRes = await createClientWalletState(
        "honest",
        issued,
        { privateKey: kp.privateKey, publicKeyRaw: pubRaw },
        trust,
      );
      if (!walletRes.ok) throw new Error(`createClientWalletState: ${walletRes.error}`);

      const reqRes = await fetch(`${localBase}/__device-api/request`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scenarioId: "cuj1_klos_45" }),
      });
      const reqData = await reqRes.json();

      const prompt = await clientParseRequest(walletRes.value, reqData.qrText, trust, Math.floor(Date.now() / 1000));
      if (!prompt.ok) throw new Error(`clientParseRequest: ${prompt.error}`);
      const signed = await clientProcessRequestAndSign(
        walletRes.value,
        prompt.value,
        { privateKey: kp.privateKey, publicKeyRaw: pubRaw },
        {},
        Date.now(),
      );

      const verRes = await fetch(`${localBase}/__device-api/verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ merchantId: reqData.merchantId, qrText: signed.qrText }),
      });
      const verData = await verRes.json();
      if (!verData.ok) throw new Error(`verify failed: ${JSON.stringify(verData)}`);

      const syncRes = await fetch(`${localBase}/__device-api/sync`, { method: "POST" });
      const syncData = await syncRes.json();
      if (!syncData["Sklep Spożywczy Kłos"] || syncData["Sklep Spożywczy Kłos"].acceptedReceipts !== 1) {
        throw new Error(`sync failed: ${JSON.stringify(syncData)}`);
      }

      console.log(`DEVICE_BRIDGE_SELF_TEST_OK (frame=${signed.frameRawBytes}B, checks=${verData.checks.length})`);
      await cleanup();
      return;
    } catch (err) {
      console.error("DEVICE_BRIDGE_SELF_TEST_FAILED:", err);
      await cleanup();
      process.exitCode = 1;
      return;
    }
  }

  // Tryb interaktywny dla fizycznego telefonu:
  const adb = trySetupAdbReverse(actualPwaPort, chosenApiPort);
  const lanIps = detectLanIps();

  console.log("\n=== mTarcza — Live Device Test Bridge ===");
  console.log(`Konsola testowa (laptop):  ${localBase}/__device-test`);
  console.log(`Aplikacja PWA (laptop):    ${localBase}/`);
  console.log(`Panel Sztabu (laptop):     ${localBase}/dashboard`);
  console.log(`Backend Centrali:          ${apiBaseUrl}`);
  if (adb.reversed) {
    console.log(`\n[USB ADB AKTYWNY] Podpięte urządzenia: ${adb.devices.join(", ")}`);
    console.log(`  -> Otwórz w Chrome na telefonie: http://localhost:${actualPwaPort}`);
    console.log("     (localhost przez ADB reverse jest traktowany jako HTTPS — kamera QR działa od razu!)");
  } else {
    console.log(
      `\n[USB ADB] ${adb.adbAvailable ? "Brak podpiętego telefonu z debugowaniem USB." : "Narzędzie adb nie jest w PATH."}`,
    );
    if (lanIps.length > 0) {
      console.log("[Wi-Fi LAN] Adresy w sieci lokalnej:");
      for (const ip of lanIps) {
        console.log(`  -> http://${ip}:${actualPwaPort}`);
      }
      console.log(
        "  Uwaga: kamera QR na telefonie po Wi-Fi wymaga HTTPS (użyj np. tunelu cloudflared/ngrok albo USB adb reverse).",
      );
      console.log("  Bez HTTPS nadal działa tryb fallback (kopiuj/wklej kod MT1:...).");
    }
  }
  console.log("\nNaciśnij Ctrl+C, aby zakończyć.\n");

  const onSignal = () => {
    void cleanup().finally(() => process.exit(0));
  };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
