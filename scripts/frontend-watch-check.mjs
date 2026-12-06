#!/usr/bin/env node
// Szybki loop walidacji frontendu (TypeScript + Vitest + syntax + build + bramka anti-ui-slop z SKILL.md).
//
// Flagi:
//   --pull        pobiera informacje o nowych commitach na origin/main (tylko gdy śledzone pliki są czyste)
//   --skip-build  pomija vite build (szybszy tryb iteracyjny)
//   --json        wypisuje podsumowanie JSON na stdout
//
// Zapisuje raporty:
//   - test-results/frontend-loop.md
//   - docs/FRONTEND_REVIEW.md (w formacie /caveman-review)

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const RESULTS_DIR = path.join(REPO_ROOT, "test-results");

const argv = process.argv.slice(2);
const DO_PULL = argv.includes("--pull");
const SKIP_BUILD = argv.includes("--skip-build");
const AS_JSON = argv.includes("--json");

const NPM_CMD = process.platform === "win32" ? "npm.cmd" : "npm";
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

function findLineNumber(content, index) {
  return content.slice(0, index).split(/\r?\n/).length;
}

function checkAntiUiSlop() {
  const start = Date.now();
  const findings = [];
  const targets = [
    ...listFiles(path.join(REPO_ROOT, "apps/pwa/src"), /\.(css|ts|tsx)$/),
    path.join(REPO_ROOT, "docs/presentation/slides.html"),
  ].filter((f) => existsSync(f));

  const addFinding = (file, line, severity, problem, fix) => {
    findings.push({
      file: path.relative(REPO_ROOT, file),
      line,
      severity,
      problem,
      fix,
      formatted: `${path.relative(REPO_ROOT, file)}:L${line}: ${severity} ${problem}. ${fix}.`,
    });
  };

  for (const file of targets) {
    const content = readFileSync(file, "utf8");
    const lines = content.split(/\r?\n/);
    const isCss = file.endsWith(".css") || file.endsWith(".html");
    const isPresentation = file.endsWith("slides.html");

    // 1. Disallowed slop palettes & patterns
    const slopHex = /#(6366f1|38bdf8|a855f7|c084fc|818cf8)\b/gi;
    for (const m of content.matchAll(slopHex)) {
      addFinding(
        file,
        findLineNumber(content, m.index),
        "🔴 bug:",
        `slop gradient hex \`${m[0]}\``,
        "replace with OLED palette token",
      );
    }
    for (const m of content.matchAll(/background-clip:\s*text/gi)) {
      addFinding(
        file,
        findLineNumber(content, m.index),
        "🔴 bug:",
        "`background-clip: text` gradient headline",
        "use solid high-contrast text color",
      );
    }
    for (const m of content.matchAll(/\.bento-spotlight/gi)) {
      addFinding(
        file,
        findLineNumber(content, m.index),
        "🔴 bug:",
        "`.bento-spotlight` cursor halo",
        "remove spotlight overlay",
      );
    }

    // 2. Non-compositor transitions & transition: all
    for (const m of content.matchAll(/transition\s*:\s*all\b/gi)) {
      addFinding(
        file,
        findLineNumber(content, m.index),
        "🔴 bug:",
        "`transition: all` violates compositor-only rule",
        "animate only `transform` and `opacity`",
      );
    }
    for (const m of content.matchAll(/transition\s*:[^;\n]*\b(width|height|top|left)\b/gi)) {
      addFinding(
        file,
        findLineNumber(content, m.index),
        "🔴 bug:",
        `non-compositor transition on \`${m[1]}\``,
        "use `transform: scaleX(...)` or `translate`",
      );
    }

    // 3. overflow-x: hidden vs clip on body
    const bodyMatch = content.match(/(?:^|\n)[^{]*\bbody\b[^{]*\{[^}]*\}/is);
    if (bodyMatch) {
      const bodyBlock = bodyMatch[0];
      const bodyStartLine = findLineNumber(content, bodyMatch.index);
      if (/overflow-x\s*:\s*hidden/i.test(bodyBlock)) {
        addFinding(
          file,
          bodyStartLine,
          "🔴 bug:",
          "`body` uses `overflow-x: hidden`",
          "replace with `overflow-x: clip`",
        );
      } else if ((file.endsWith("theme.css") || isPresentation) && !/overflow-x\s*:\s*clip/i.test(bodyBlock)) {
        addFinding(
          file,
          bodyStartLine,
          "🟡 risk:",
          "`body` missing `overflow-x: clip`",
          "add `overflow-x: clip` to `body`",
        );
      }
    }

    // 4. prefers-reduced-motion & :active scale feedback on primary stylesheets
    if (file.endsWith("theme.css") || file.endsWith("DashboardPage.css") || isPresentation) {
      if (!/prefers-reduced-motion/i.test(content)) {
        addFinding(
          file,
          1,
          "🟡 risk:",
          "missing `@media (prefers-reduced-motion: reduce)` guard",
          "add reduced-motion media rule",
        );
      }
      if (!/:active[\s\S]{0,120}scale\(/i.test(content)) {
        addFinding(
          file,
          1,
          "🟡 risk:",
          "missing tactile `:active` `scale(0.97)` feedback",
          "add `:not(:disabled):active { transform: scale(0.97); }` with compositor transition",
        );
      }
    }

    // 5. outline: none without forced-colors fallback
    for (const m of content.matchAll(/outline\s*:\s*(?:none|0)\b/gi)) {
      if (!/forced-colors\s*:\s*active/i.test(content)) {
        addFinding(
          file,
          findLineNumber(content, m.index),
          "🟡 risk:",
          "`outline: none` without `@media (forced-colors: active)` fallback",
          "add `forced-colors: active` outline rule",
        );
      }
    }

    // 6. Boxed monospace in badges/pills/kbd/nav or ctx.font
    if (isCss) {
      for (const m of content.matchAll(/\.(badge|pill|kbd|nav[a-z-]*)\s*\{[^}]*\}/gi)) {
        if (/ui-monospace|Menlo|JetBrains Mono/i.test(m[0])) {
          addFinding(
            file,
            findLineNumber(content, m.index),
            "🟡 risk:",
            `monospace inside \`.${m[1]}\``,
            "use proportional sans font",
          );
        }
      }
    }
    for (const m of content.matchAll(/ctx\.font\s*=[^;\n]*(ui-monospace|Menlo|JetBrains Mono|monospace)/gi)) {
      addFinding(
        file,
        findLineNumber(content, m.index),
        "🔴 bug:",
        "monospace font inside canvas `ctx.font`",
        "use proportional sans font",
      );
    }

    // 7. Button microcopy leaks (: ON / : OFF / [D] / (N))
    if (file.endsWith(".tsx") || isPresentation) {
      for (const m of content.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/gi)) {
        const inner = m[1]
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        if (/:\s*(ON|OFF)\b|\[[A-Z]\]|\([A-Z]\)/.test(inner)) {
          addFinding(
            file,
            findLineNumber(content, m.index),
            "🟡 risk:",
            `button microcopy artifact \`${inner}\``,
            "remove shortcut or `: ON/: OFF` hint from visible button text",
          );
        }
      }
    }

    // 8. Orphan cell risk on .dash-kpis (4 KPI cards)
    if (file.endsWith("DashboardPage.css")) {
      const kpiMatch = content.match(/\.dash-kpis\s*\{[^}]*\}/i);
      if (kpiMatch && /auto-fit/i.test(kpiMatch[0])) {
        addFinding(
          file,
          findLineNumber(content, kpiMatch.index),
          "🟡 risk:",
          "`.dash-kpis` uses `auto-fit` (orphan cell on 3-col widths for 4 KPIs)",
          "use explicit packed columns `4 -> 2 -> 1`",
        );
      }
    }

    // 9. Unboxed inline style spacing leak check in React JSX (strictly informational nit)
    if (file.endsWith(".tsx")) {
      lines.forEach((lineText, idx) => {
        if (/style=\{\{\s*marginBottom:/.test(lineText)) {
          addFinding(file, idx + 1, "🔵 nit:", "inline `marginBottom` style in JSX", "move spacing to CSS class");
        }
      });
    }
  }

  const hardFails = findings.filter((f) => f.severity.startsWith("🔴") || f.severity.startsWith("🟡"));
  return {
    ok: hardFails.length === 0,
    durationMs: Date.now() - start,
    findings,
  };
}

async function maybeCheckOrigin() {
  const status = await runProcess("git", ["status", "--porcelain", "-uno"]);
  if (status.code !== 0) return { ok: false, note: "git status failed" };
  if (status.stdout.trim().length > 0) {
    return { ok: true, note: "skipped fetch (dirty tracked tree)" };
  }
  const fetchRes = await runProcess("git", ["fetch", "origin"]);
  if (fetchRes.code !== 0) {
    return { ok: false, note: `git fetch failed: ${fetchRes.stderr.trim().slice(0, 120)}` };
  }
  const logRes = await runProcess("git", ["log", "--oneline", "main..origin/main"]);
  const ahead = logRes.stdout.trim();
  return {
    ok: true,
    note: ahead ? `new commits on origin/main:\n${ahead}` : "origin/main up to date",
  };
}

async function main() {
  mkdirSync(RESULTS_DIR, { recursive: true });
  const tStart = Date.now();
  const gitInfo = DO_PULL ? await maybeCheckOrigin() : null;

  const tscCmd = existsSync(TSC_BIN) ? TSC_BIN : NPX_CMD;
  const tscPrefix = existsSync(TSC_BIN) ? [] : ["tsc"];
  const vitestCmd = existsSync(VITEST_BIN) ? VITEST_BIN : NPX_CMD;
  const vitestPrefix = existsSync(VITEST_BIN) ? [] : ["vitest"];
  const pwaJson = path.join(RESULTS_DIR, "fast-pwa.json");

  const scriptFiles = listFiles(path.join(REPO_ROOT, "scripts"), /\.mjs$/).map((f) => path.relative(REPO_ROOT, f));

  const [typecheckRes, pwaTestRes, syntaxResList, slopRes] = await Promise.all([
    runProcess(tscCmd, [...tscPrefix, "--noEmit", "-p", "apps/pwa/tsconfig.json"]),
    runProcess(vitestCmd, [...vitestPrefix, "run", "--reporter=json", `--outputFile=${pwaJson}`], {
      cwd: path.join(REPO_ROOT, "apps/pwa"),
    }),
    Promise.all(scriptFiles.map((f) => runProcess(process.execPath, ["--check", f]))),
    Promise.resolve(checkAntiUiSlop()),
  ]);

  let buildRes = { code: 0, durationMs: 0, stdout: "", stderr: "" };
  if (!SKIP_BUILD) {
    buildRes = await runProcess(NPM_CMD, ["run", "build", "-w", "@mtarcza/pwa"]);
  }

  const pwaParsed = parseVitestJson(pwaJson);
  const syntaxOk = syntaxResList.every((r) => r.code === 0);
  const syntaxMs = syntaxResList.reduce((acc, r) => acc + r.durationMs, 0);

  const stages = [
    {
      id: "typecheck:pwa",
      ok: typecheckRes.code === 0,
      durationMs: typecheckRes.durationMs,
      detail: (typecheckRes.stdout + "\n" + typecheckRes.stderr).trim(),
    },
    {
      id: "unit:pwa",
      ok: pwaTestRes.code === 0 && (!pwaParsed || pwaParsed.failed === 0),
      durationMs: pwaTestRes.durationMs,
      tests: pwaParsed ? `${pwaParsed.passed}/${pwaParsed.total}` : "—",
      failures: pwaParsed?.failures ?? [],
    },
    {
      id: "syntax:mjs",
      ok: syntaxOk,
      durationMs: syntaxMs,
      tests: `${scriptFiles.length} files`,
    },
    ...(!SKIP_BUILD
      ? [
          {
            id: "build:pwa",
            ok: buildRes.code === 0,
            durationMs: buildRes.durationMs,
            tests: buildRes.code === 0 ? "SW + key-guard OK" : "FAIL",
            detail: (buildRes.stdout + "\n" + buildRes.stderr).trim(),
          },
        ]
      : []),
    {
      id: "gate:anti-ui-slop",
      ok: slopRes.ok,
      durationMs: slopRes.durationMs,
      tests: `${slopRes.findings.length} findings`,
    },
  ];

  const allOk = stages.every((s) => s.ok);
  const totalMs = Date.now() - tStart;

  const reviewLines = [
    `# Frontend Review (/caveman-review)`,
    ``,
    `Status: ${allOk ? "PASS" : "FAIL"} (${(totalMs / 1000).toFixed(2)} s)`,
    ...(gitInfo ? [`Git: ${gitInfo.note}`] : []),
    ``,
    ...(slopRes.findings.length === 0
      ? [`Zero anti-ui-slop findings.`]
      : slopRes.findings.map((f) => `- \`${f.formatted}\``)),
    ``,
  ];

  const reportLines = [
    `# mTarcza — Fast Frontend Loop`,
    ``,
    `- **Status:** ${allOk ? "PASS" : "FAIL"}`,
    `- **Czas:** ${(totalMs / 1000).toFixed(2)} s`,
    ...(gitInfo ? [`- **Git:** ${gitInfo.note}`] : []),
    ``,
    `| Etap | Status | Wynik | Czas |`,
    `| --- | --- | ---: | ---: |`,
    ...stages.map(
      (s) =>
        `| \`${s.id}\` | ${s.ok ? "PASS" : "**FAIL**"} | ${s.tests ?? "—"} | ${(s.durationMs / 1000).toFixed(2)} s |`,
    ),
    ``,
    ...reviewLines,
  ];

  writeFileSync(path.join(RESULTS_DIR, "frontend-loop.md"), reportLines.join("\n"), "utf8");
  writeFileSync(path.join(REPO_ROOT, "docs/FRONTEND_REVIEW.md"), reviewLines.join("\n"), "utf8");

  if (AS_JSON) {
    console.log(JSON.stringify({ ok: allOk, totalMs, stages, findings: slopRes.findings }, null, 2));
  } else {
    console.log(`\n=== mTarcza Fast Frontend Check (${(totalMs / 1000).toFixed(2)} s) ===`);
    for (const s of stages) {
      console.log(`  ${s.ok ? "✓" : "✕"} ${s.id.padEnd(18)} ${String(s.tests ?? "").padEnd(20)} [${s.durationMs} ms]`);
    }
    if (slopRes.findings.length > 0) {
      for (const f of slopRes.findings) console.log(`    ${f.formatted}`);
    }
    console.log(`Status: ${allOk ? "PASS" : "FAIL"} | Review: docs/FRONTEND_REVIEW.md\n`);
  }

  process.exitCode = allOk ? 0 : 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
