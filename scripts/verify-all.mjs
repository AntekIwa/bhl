#!/usr/bin/env node
// Zunifikowany runner frameworku testowego mTarcza — gotowy pod pętlę /goal.
//
// Uruchamia kolejno wszystkie warstwy weryfikacji:
//   1. typecheck (core, server, pwa)
//   2. build (core -> server -> pwa + weryfikacja apps/pwa/dist/sw.js)
//   3. unit:core (@mtarcza/core)
//   4. unit:server (@mtarcza/server)
//   5. unit:pwa (@mtarcza/pwa)
//   6. spec (tests/spec/**/*.test.ts — kryptografia, budżety QR, prywatność, stany, symulacje)
//   7. e2e (tests/e2e/**/*.spec.ts — wielotelefonowy Playwright, role/UI izolacja, SW offline, CUJ 1-4)
//   8. device:selftest (tests/device/phone-bridge.mjs --self-test — most pod fizyczny telefon)
//
// Zapisuje raporty:
//   - test-results/summary.json (maszynowy dla agentów / CI)
//   - test-results/report.md    (czytelna lista wszystkich zaliczonych i oblanych asercji)
// Kod wyjścia: 0 WYŁĄCZNIE gdy 100% etapów przechodzi bez błędów.

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const RESULTS_DIR = path.join(REPO_ROOT, "test-results");

const argv = process.argv.slice(2);
const FAST = argv.includes("--fast");
const SKIP_BUILD = argv.includes("--skip-build");
const ONLY_ARG = argv.find((a) => a.startsWith("--only="))?.split("=")[1];

const NPM_CMD = process.platform === "win32" ? "npm.cmd" : "npm";
const NPX_CMD = process.platform === "win32" ? "npx.cmd" : "npx";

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
      resolve({
        code: code ?? 1,
        durationMs: Date.now() - start,
        stdout,
        stderr,
      });
    });
  });
}

function parseVitestJson(jsonPath) {
  if (!existsSync(jsonPath)) return null;
  try {
    const raw = JSON.parse(readFileSync(jsonPath, "utf8"));
    const failures = [];
    for (const suite of raw.testResults ?? []) {
      const relFile = path.relative(REPO_ROOT, suite.name ?? "").replace(/\\/g, "/");
      for (const t of suite.assertionResults ?? []) {
        if (t.status === "failed") {
          const msg = (t.failureMessages ?? []).join("\n").trim();
          const firstLine = msg.split(/\r?\n/).find((l) => l.trim().length > 0) ?? msg;
          failures.push({
            file: relFile,
            title: t.fullName ?? t.title,
            summary: firstLine,
            detail: msg.slice(0, 1200),
          });
        }
      }
      if (suite.status === "failed" && (suite.assertionResults ?? []).length === 0) {
        failures.push({
          file: relFile,
          title: "Suite load/setup error",
          summary: (suite.message ?? "Unknown error").split(/\r?\n/)[0],
          detail: (suite.message ?? "").slice(0, 1200),
        });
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

function buildStages() {
  const all = [
    {
      id: "typecheck",
      group: "build",
      title: "Typecheck (@mtarcza/core, server, pwa)",
      run: () => runProcess(NPM_CMD, ["run", "typecheck"]),
    },
    {
      id: "build",
      group: "build",
      title: "Build monorepo + Service Worker",
      run: async () => {
        const res = await runProcess(NPM_CMD, ["run", "build"]);
        if (res.code === 0 && !existsSync(path.join(REPO_ROOT, "apps/pwa/dist/sw.js"))) {
          return {
            ...res,
            code: 1,
            stderr: `${res.stderr}\nMissing generated Service Worker: apps/pwa/dist/sw.js`,
          };
        }
        return res;
      },
    },
    {
      id: "unit:core",
      group: "unit",
      title: "Unit testy @mtarcza/core",
      vitestJson: path.join(RESULTS_DIR, "vitest-core.json"),
      run: () =>
        runProcess(NPX_CMD, [
          "vitest",
          "run",
          "--reporter=json",
          `--outputFile=${path.join(RESULTS_DIR, "vitest-core.json")}`,
        ], { cwd: path.join(REPO_ROOT, "packages/core") }),
    },
    {
      id: "unit:server",
      group: "unit",
      title: "Integracyjne testy @mtarcza/server",
      vitestJson: path.join(RESULTS_DIR, "vitest-server.json"),
      run: () =>
        runProcess(NPX_CMD, [
          "vitest",
          "run",
          "--reporter=json",
          `--outputFile=${path.join(RESULTS_DIR, "vitest-server.json")}`,
        ], { cwd: path.join(REPO_ROOT, "apps/server") }),
    },
    {
      id: "unit:pwa",
      group: "unit",
      title: "Unit testy @mtarcza/pwa",
      vitestJson: path.join(RESULTS_DIR, "vitest-pwa.json"),
      run: () =>
        runProcess(NPX_CMD, [
          "vitest",
          "run",
          "--reporter=json",
          `--outputFile=${path.join(RESULTS_DIR, "vitest-pwa.json")}`,
        ], { cwd: path.join(REPO_ROOT, "apps/pwa") }),
    },
    {
      id: "spec",
      group: "spec",
      title: "Spec-Conformance, stany i symulacje adwersarialne (tests/spec)",
      vitestJson: path.join(RESULTS_DIR, "vitest-spec.json"),
      run: () =>
        runProcess(NPX_CMD, [
          "vitest",
          "run",
          "--config",
          "tests/vitest.spec.config.ts",
          "--reporter=json",
          `--outputFile=${path.join(RESULTS_DIR, "vitest-spec.json")}`,
        ]),
    },
    {
      id: "e2e",
      group: "e2e",
      title: "Playwright E2E: wiele telefonów, role/UI, offline SW, CUJ 1-4 (tests/e2e)",
      vitestJson: path.join(RESULTS_DIR, "vitest-e2e.json"),
      run: () =>
        runProcess(NPX_CMD, [
          "vitest",
          "run",
          "--config",
          "tests/vitest.e2e.config.ts",
          "--reporter=json",
          `--outputFile=${path.join(RESULTS_DIR, "vitest-e2e.json")}`,
        ]),
    },
    {
      id: "device:selftest",
      group: "device",
      title: "Most fizycznego telefonu (ADB/LAN --self-test)",
      run: () => runProcess(process.execPath, ["tests/device/phone-bridge.mjs", "--self-test"]),
    },
  ];

  return all.filter((s) => {
    if (SKIP_BUILD && s.group === "build") return false;
    if (FAST && (s.group === "e2e" || s.group === "device")) return false;
    if (ONLY_ARG && s.group !== ONLY_ARG && s.id !== ONLY_ARG) return false;
    return true;
  });
}

function renderMarkdownReport(summary) {
  const lines = [
    `# mTarcza — Raport weryfikacji frameworku testowego`,
    ``,
    `- **Status:** ${summary.ok ? "PASS (100%)" : "FAIL"}`,
    `- **Wygenerowano:** ${summary.generatedAt}`,
    `- **Łączny czas:** ${(summary.totalDurationMs / 1000).toFixed(1)} s`,
    `- **Testy:** ${summary.totals.passed} zaliczone / ${summary.totals.failed} oblane / ${summary.totals.total} łącznie`,
    ``,
    `## Podsumowanie etapów`,
    ``,
    `| Etap | Status | Testy (pass/total) | Czas |`,
    `| --- | --- | ---: | ---: |`,
  ];

  for (const s of summary.stages) {
    const countStr = s.tests ? `${s.tests.passed}/${s.tests.total}` : "—";
    lines.push(`| \`${s.id}\` — ${s.title} | ${s.ok ? "PASS" : "**FAIL**"} | ${countStr} | ${(s.durationMs / 1000).toFixed(1)} s |`);
  }

  const allFailures = summary.stages.flatMap((s) =>
    (s.failures ?? []).map((f) => ({ stage: s.id, ...f })),
  );

  if (allFailures.length > 0) {
    lines.push(``, `## Lista niespełnionych wymagań / błędów do naprawy (dla pętli /goal)`, ``);
    allFailures.forEach((f, idx) => {
      lines.push(`### ${idx + 1}. [${f.stage}] ${f.title}`);
      if (f.file) lines.push(`- **Plik:** \`${f.file}\``);
      lines.push(`- **Błąd:** ${f.summary}`);
      lines.push(``, "```text", f.detail, "```", ``);
    });
  } else {
    lines.push(``, `Wszystkie etapy i asercje zgodne ze specyfikacją przeszły pomyślnie.`);
  }

  return lines.join("\n");
}

async function main() {
  mkdirSync(RESULTS_DIR, { recursive: true });
  const stages = buildStages();
  const results = [];
  const startAll = Date.now();

  console.log(`\n=== mTarcza Verification Framework (${stages.length} etapów) ===\n`);

  for (const stage of stages) {
    process.stdout.write(`▶ [${stage.id}] ${stage.title} ... `);
    const res = await stage.run();
    const parsed = stage.vitestJson ? parseVitestJson(stage.vitestJson) : null;
    const ok = res.code === 0 && (!parsed || parsed.failed === 0);

    const failures = parsed?.failures ?? [];
    if (!ok && failures.length === 0) {
      const combined = `${res.stderr}\n${res.stdout}`.trim();
      failures.push({
        file: "",
        title: stage.title,
        summary: combined.split(/\r?\n/).find((l) => l.trim().length > 0) ?? `Exit code ${res.code}`,
        detail: combined.slice(-1500),
      });
    }

    results.push({
      id: stage.id,
      title: stage.title,
      ok,
      exitCode: res.code,
      durationMs: res.durationMs,
      tests: parsed ? { total: parsed.total, passed: parsed.passed, failed: parsed.failed } : null,
      failures,
    });

    const stats = parsed ? ` (${parsed.passed}/${parsed.total})` : "";
    console.log(`${ok ? "PASS" : "FAIL"}${stats} [${(res.durationMs / 1000).toFixed(1)}s]`);
    if (!ok) {
      for (const f of failures) {
        console.log(`    ✕ ${f.title}: ${f.summary}`);
      }
    }
  }

  const totals = results.reduce(
    (acc, r) => {
      if (r.tests) {
        acc.total += r.tests.total;
        acc.passed += r.tests.passed;
        acc.failed += r.tests.failed;
      }
      return acc;
    },
    { total: 0, passed: 0, failed: 0 },
  );

  const summary = {
    ok: results.every((r) => r.ok),
    generatedAt: new Date().toISOString(),
    totalDurationMs: Date.now() - startAll,
    totals,
    stages: results,
  };

  const jsonOut = path.join(RESULTS_DIR, "summary.json");
  const mdOut = path.join(RESULTS_DIR, "report.md");
  writeFileSync(jsonOut, JSON.stringify(summary, null, 2), "utf8");
  writeFileSync(mdOut, renderMarkdownReport(summary), "utf8");

  console.log(`\n=== Podsumowanie: ${summary.ok ? "PASS (100%)" : `FAIL (${totals.failed} błędów)`} ===`);
  console.log(`Raport Markdown: ${path.relative(REPO_ROOT, mdOut)}`);
  console.log(`Raport JSON:     ${path.relative(REPO_ROOT, jsonOut)}\n`);

  process.exitCode = summary.ok ? 0 : 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
