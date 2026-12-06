#!/usr/bin/env node
// Szybka pętla walidacji backendu, protokołu @mtarcza/core oraz kontraktu FE<->BE (< 10 s).
//
// Flagi:
//   --pull   pobiera zmiany z origin/main (tylko gdy working tree jest czyste)
//   --json   wypisuje podsumowanie JSON na stdout
//
// Zapisuje raport w test-results/backend-loop.md.
// Jeśli wykryje niezgodność kontraktu po stronie frontendu (apps/pwa), zapisuje feedback w docs/FRONTEND_FEEDBACK.md.

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const RESULTS_DIR = path.join(REPO_ROOT, "test-results");

const argv = process.argv.slice(2);
const DO_PULL = argv.includes("--pull");
const AS_JSON = argv.includes("--json");
const NPX_CMD = process.platform === "win32" ? "npx.cmd" : "npx";
const TSC_BIN = path.join(REPO_ROOT, "node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
const VITEST_BIN = path.join(REPO_ROOT, "node_modules", ".bin", process.platform === "win32" ? "vitest.cmd" : "vitest");

function runProcess(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    const start = Date.now();
    const isWinCmd = process.platform === "win32" && /\.(cmd|bat)$/i.test(cmd);
    const spawnCmd = isWinCmd ? "cmd.exe" : cmd;
    const spawnArgs = isWinCmd ? ["/d", "/s", "/c", cmd, ...args] : args;
    const child = spawn(spawnCmd, spawnArgs, {
      cwd: opts.cwd ?? REPO_ROOT,
      env: { ...process.env, FORCE_COLOR: "0" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => {
      stdout += d.toString("utf8");
    });
    child.stderr.on("data", (d) => {
      stderr += d.toString("utf8");
    });
    child.on("close", (code) => {
      resolve({ code: code ?? 1, durationMs: Date.now() - start, stdout, stderr });
    });
  });
}

function listFiles(dir, extFilter) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...listFiles(full, extFilter));
    } else if (!extFilter || extFilter.test(full)) {
      out.push(full);
    }
  }
  return out;
}

function normalizeRoutePattern(rawPath) {
  return rawPath
    .split("?")[0]
    .replace(/\$\{[^}]+\}/g, ":param")
    .replace(/:[A-Za-z0-9_]+/g, ":param");
}

function parseServerRoutes() {
  const routes = [];
  const serverFiles = [
    path.join(REPO_ROOT, "apps/server/src/app.ts"),
    ...listFiles(path.join(REPO_ROOT, "apps/server/src/routes"), /\.ts$/),
  ];
  const routeRe = /app\.(get|post|put|patch|delete)(?:<[^>]*>)?\(\s*["'](\/api\/[^"']+)["']/g;
  for (const file of serverFiles) {
    if (!existsSync(file)) continue;
    const content = readFileSync(file, "utf8");
    for (const m of content.matchAll(routeRe)) {
      routes.push({
        method: m[1].toUpperCase(),
        rawPath: m[2],
        pattern: normalizeRoutePattern(m[2]),
        file: path.relative(REPO_ROOT, file),
      });
    }
  }
  return routes;
}

function scanFrontendApiCalls() {
  const calls = [];
  const pwaFiles = listFiles(path.join(REPO_ROOT, "apps/pwa/src"), /\.(ts|tsx)$/);
  const apiStringRe = /(["'`])(\/api\/[^"'`\s)]+)\1/g;

  for (const file of pwaFiles) {
    const content = readFileSync(file, "utf8");
    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      for (const m of line.matchAll(apiStringRe)) {
        const rawUrl = m[2];
        const ctxWindow = lines.slice(Math.max(0, idx - 3), Math.min(lines.length, idx + 8)).join("\n");
        const nextLines = lines.slice(Math.max(0, idx - 1), Math.min(lines.length, idx + 4)).join("\n");
        let method = "GET";
        if (
          /\bpostSync\b|\bissueCertificate\b|\brevokeCertificate\b|\benrollMerchant\b/.test(line) ||
          /method:\s*["']POST["']/.test(ctxWindow) ||
          /["']POST["']/.test(nextLines) ||
          /json\(/.test(nextLines)
        ) {
          method = "POST";
        }
        calls.push({
          file: path.relative(REPO_ROOT, file),
          line: idx + 1,
          rawUrl,
          pattern: normalizeRoutePattern(rawUrl),
          method,
          ctxWindow,
        });
      }
    });
  }
  return calls;
}

function parseVitestJson(jsonPath) {
  if (!existsSync(jsonPath)) return null;
  try {
    const raw = JSON.parse(readFileSync(jsonPath, "utf8"));
    const failures = [];
    for (const suite of raw.testResults ?? []) {
      const relFile = path.relative(REPO_ROOT, suite.name ?? "");
      for (const t of suite.assertionResults ?? []) {
        if (t.status === "failed") {
          const msg = (t.failureMessages ?? []).join("\n").trim();
          failures.push({
            file: relFile,
            title: t.fullName ?? t.title,
            summary: msg.split(/\r?\n/).find((l) => l.trim().length > 0) ?? msg,
          });
        }
      }
    }
    return {
      total: raw.numTotalTests ?? 0,
      passed: raw.numPassedTests ?? 0,
      failed: raw.numFailedTests ?? 0,
      failures,
    };
  } catch {
    return null;
  }
}

async function auditFeBeContract() {
  const start = Date.now();
  const issues = [];
  const serverRoutes = parseServerRoutes();
  const feCalls = scanFrontendApiCalls();

  // 1. Sprawdź czy każde wywołanie /api/* w PWA ma odpowiadający endpoint w Fastify
  for (const call of feCalls) {
    const matched = serverRoutes.find((r) => r.pattern === call.pattern && r.method === call.method);
    if (!matched) {
      const anyMethodMatch = serverRoutes.find((r) => r.pattern === call.pattern);
      issues.push({
        area: "PWA -> Backend route",
        file: `${call.file}:${call.line}`,
        detail: anyMethodMatch
          ? `PWA wywołuje ${call.method} ${call.rawUrl}, a serwer ma ${anyMethodMatch.method} ${anyMethodMatch.rawPath}`
          : `PWA wywołuje ${call.method} ${call.rawUrl}, którego nie ma w apps/server`,
      });
    }

    // 2. Chronione endpointy muszą używać nagłówka Authorization: Bearer
    if (
      (call.rawUrl.startsWith("/api/admin/") || call.rawUrl.startsWith("/api/dashboard/")) &&
      !/staffFetch|authorization|Bearer/i.test(call.ctxWindow)
    ) {
      issues.push({
        area: "Auth header",
        file: `${call.file}:${call.line}`,
        detail: `Chroniony endpoint ${call.rawUrl} wywołany bez nagłówka Authorization: Bearer`,
      });
    }

    // 3. POST /api/sync musi wysyłać application/octet-stream
    if (call.rawUrl === "/api/sync" && !/application\/octet-stream/.test(call.ctxWindow)) {
      issues.push({
        area: "Content-Type /api/sync",
        file: `${call.file}:${call.line}`,
        detail: `Wywołanie /api/sync powinno wysyłać Content-Type: application/octet-stream`,
      });
    }
  }

  // 4. Strażnik prywatnych kluczy w bundlu PWA (jeśli dist istnieje)
  const pwaDist = path.join(REPO_ROOT, "apps/pwa/dist");
  let keyGuardNote = "pominięto (brak dist)";
  if (existsSync(pwaDist)) {
    const guard = await runProcess(process.execPath, ["apps/pwa/scripts/check-no-private-keys.mjs"]);
    if (guard.code !== 0) {
      issues.push({
        area: "PWA security bundle",
        file: "apps/pwa/dist",
        detail: guard.stderr.trim() || guard.stdout.trim(),
      });
      keyGuardNote = "FAIL";
    } else {
      keyGuardNote = "OK";
    }
  }

  return {
    ok: issues.length === 0,
    durationMs: Date.now() - start,
    serverRoutesCount: serverRoutes.length,
    feCallsCount: feCalls.length,
    keyGuardNote,
    issues,
  };
}

async function maybePull() {
  const status = await runProcess("git", ["status", "--porcelain", "-uno"]);
  if (status.code !== 0) return { pulled: false, note: "git status failed" };
  if (status.stdout.trim().length > 0) {
    return { pulled: false, note: "pominięto pull (brudne drzewo robocze)" };
  }
  const fetchRes = await runProcess("git", ["fetch", "origin"]);
  if (fetchRes.code !== 0) {
    return { pulled: false, note: `git fetch nieudany (${fetchRes.stderr.trim().slice(0, 120)})` };
  }
  const pullRes = await runProcess("git", ["pull", "--ff-only", "origin", "main"]);
  if (pullRes.code !== 0) {
    return { pulled: false, note: `git pull --ff-only nieudany (${pullRes.stderr.trim().slice(0, 120)})` };
  }
  return { pulled: true, note: pullRes.stdout.trim() || "Already up to date." };
}

async function main() {
  mkdirSync(RESULTS_DIR, { recursive: true });
  const tStart = Date.now();
  const pullInfo = DO_PULL ? await maybePull() : null;

  const tscCmd = existsSync(TSC_BIN) ? TSC_BIN : NPX_CMD;
  const tscPrefix = existsSync(TSC_BIN) ? [] : ["tsc"];
  const vitestCmd = existsSync(VITEST_BIN) ? VITEST_BIN : NPX_CMD;
  const vitestPrefix = existsSync(VITEST_BIN) ? [] : ["vitest"];

  // 1. Szybki równoległy typecheck core + server + pwa
  const [typecheckRes, typecheckServerRes, typecheckPwaRes] = await Promise.all([
    runProcess(tscCmd, [...tscPrefix, "--noEmit", "-p", "packages/core/tsconfig.json"]),
    runProcess(tscCmd, [...tscPrefix, "--noEmit", "-p", "apps/server/tsconfig.json"]),
    runProcess(tscCmd, [...tscPrefix, "--noEmit", "-p", "apps/pwa/tsconfig.json"]),
  ]);
  const typecheckOk = typecheckRes.code === 0 && typecheckServerRes.code === 0 && typecheckPwaRes.code === 0;
  const typecheckMs = Math.max(typecheckRes.durationMs, typecheckServerRes.durationMs, typecheckPwaRes.durationMs);

  // 2. Unit/integracyjne core + server + spec równolegle (szybkie < 3 s!)
  const coreJson = path.join(RESULTS_DIR, "fast-core.json");
  const serverJson = path.join(RESULTS_DIR, "fast-server.json");
  const specJson = path.join(RESULTS_DIR, "fast-spec.json");

  const [coreRes, serverRes, specRes, contract] = await Promise.all([
    runProcess(vitestCmd, [...vitestPrefix, "run", "--reporter=json", `--outputFile=${coreJson}`], {
      cwd: path.join(REPO_ROOT, "packages/core"),
    }),
    runProcess(vitestCmd, [...vitestPrefix, "run", "--reporter=json", `--outputFile=${serverJson}`], {
      cwd: path.join(REPO_ROOT, "apps/server"),
    }),
    runProcess(vitestCmd, [
      ...vitestPrefix,
      "run",
      "--config",
      "tests/vitest.spec.config.ts",
      "--reporter=json",
      `--outputFile=${specJson}`,
    ]),
    auditFeBeContract(),
  ]);

  const coreParsed = parseVitestJson(coreJson);
  const serverParsed = parseVitestJson(serverJson);
  const specParsed = parseVitestJson(specJson);

  const stages = [
    {
      id: "typecheck",
      ok: typecheckOk,
      durationMs: typecheckMs,
      detail: typecheckOk
        ? "core + server + pwa OK"
        : [typecheckRes, typecheckServerRes, typecheckPwaRes]
            .filter((r) => r.code !== 0)
            .map((r) => (r.stdout + "\n" + r.stderr).trim().slice(0, 800))
            .join("\n---\n"),
    },
    {
      id: "unit:core",
      ok: coreRes.code === 0 && (!coreParsed || coreParsed.failed === 0),
      durationMs: coreRes.durationMs,
      tests: coreParsed ? `${coreParsed.passed}/${coreParsed.total}` : "—",
      failures: coreParsed?.failures ?? [],
    },
    {
      id: "unit:server",
      ok: serverRes.code === 0 && (!serverParsed || serverParsed.failed === 0),
      durationMs: serverRes.durationMs,
      tests: serverParsed ? `${serverParsed.passed}/${serverParsed.total}` : "—",
      failures: serverParsed?.failures ?? [],
    },
    {
      id: "spec",
      ok: specRes.code === 0 && (!specParsed || specParsed.failed === 0),
      durationMs: specRes.durationMs,
      tests: specParsed ? `${specParsed.passed}/${specParsed.total}` : "—",
      failures: specParsed?.failures ?? [],
    },
    {
      id: "contract:fe-be",
      ok: contract.ok,
      durationMs: contract.durationMs,
      tests: `${contract.feCallsCount} FE -> ${contract.serverRoutesCount} BE`,
      issues: contract.issues,
    },
  ];

  const allOk = stages.every((s) => s.ok);
  const totalMs = Date.now() - tStart;

  const mdLines = [
    `# mTarcza — Szybki audyt backendu i kontraktu FE↔BE`,
    ``,
    `- **Status:** ${allOk ? "PASS" : "FAIL"}`,
    `- **Czas całkowity:** ${(totalMs / 1000).toFixed(2)} s`,
    `- **Wygenerowano:** ${new Date().toISOString()}`,
    ...(pullInfo ? [`- **Git pull:** ${pullInfo.note}`] : []),
    ``,
    `| Etap | Status | Zakres / Testy | Czas |`,
    `| --- | --- | ---: | ---: |`,
    ...stages.map(
      (s) =>
        `| \`${s.id}\` | ${s.ok ? "PASS" : "**FAIL**"} | ${s.tests ?? "—"} | ${(s.durationMs / 1000).toFixed(2)} s |`,
    ),
    ``,
  ];

  if (!typecheckOk) {
    mdLines.push(`## Błędy TypeScript`, "", "```text", stages[0].detail, "```", "");
  }
  for (const s of stages) {
    if (s.failures?.length) {
      mdLines.push(`## Błędy ${s.id}`, "");
      for (const f of s.failures) mdLines.push(`- **${f.title}** (\`${f.file}\`): ${f.summary}`);
      mdLines.push("");
    }
  }
  if (contract.issues.length > 0) {
    mdLines.push(`## Niezgodności kontraktu FE↔BE`, "");
    for (const iss of contract.issues) {
      mdLines.push(`- **[${iss.area}]** \`${iss.file}\`: ${iss.detail}`);
    }
    mdLines.push("");

    const fbLines = [
      `# Feedback dla Frontendu (wykryte przez \`backend-watch-check.mjs\`)`,
      ``,
      `Data: ${new Date().toISOString()}`,
      ``,
      ...contract.issues.map((i) => `- **${i.area}** (\`${i.file}\`): ${i.detail}`),
      ``,
    ];
    writeFileSync(path.join(REPO_ROOT, "docs/FRONTEND_FEEDBACK.md"), fbLines.join("\n"), "utf8");
  }

  writeFileSync(path.join(RESULTS_DIR, "backend-loop.md"), mdLines.join("\n"), "utf8");

  if (AS_JSON) {
    console.log(JSON.stringify({ ok: allOk, totalMs, pullInfo, stages }, null, 2));
  } else {
    console.log(`\n=== mTarcza Fast Backend Check (${(totalMs / 1000).toFixed(2)} s) ===`);
    for (const s of stages) {
      console.log(`  ${s.ok ? "✓" : "✕"} ${s.id.padEnd(15)} ${String(s.tests ?? "").padEnd(20)} [${s.durationMs} ms]`);
    }
    console.log(`Status: ${allOk ? "PASS" : "FAIL"} | Raport: test-results/backend-loop.md\n`);
  }

  process.exitCode = allOk ? 0 : 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
