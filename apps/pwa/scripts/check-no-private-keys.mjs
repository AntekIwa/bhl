// Strażnik bundla: PWA nie może zawierać żadnego klucza prywatnego (JWK z polem `d` P-256 = 43 znaki
// Base64url). Klucze terminali powstają na urządzeniu przy aktywacji, klucz CA jest tylko w Centrali.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const DIST = new URL("../dist/", import.meta.url).pathname;
// `d:"..."`, `"d":"..."`, `d:'...'` po minifikacji lub w JSON-ie.
const PRIVATE_JWK = /["']?\bd["']?\s*:\s*["'][A-Za-z0-9_-]{43}["']/g;

const files = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });

const hits = files(DIST)
  .filter((f) => /\.(js|mjs|json|html|webmanifest)$/.test(f))
  .flatMap((f) =>
    [...readFileSync(f, "utf8").matchAll(PRIVATE_JWK)].map((m) => `${f.slice(DIST.length)}: ${m[0].slice(0, 12)}…`),
  );

if (hits.length > 0) {
  console.error(`✗ Bundle PWA zawiera ${hits.length} klucz(y) prywatne:\n  ${hits.join("\n  ")}`);
  process.exit(1);
}
console.log("✓ Bundle PWA bez kluczy prywatnych");
