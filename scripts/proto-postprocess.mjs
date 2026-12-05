// Post-processing wygenerowanego przez pbjs modułu ESM.
// pbjs emituje `import * as $protobuf from "protobufjs/minimal.js"`, ale protobufjs/minimal to CJS:
// w Node ESM namespace import nie widzi pól `roots`, `Reader`, `Writer`, `util`.
// Import domyślny (= module.exports) działa identycznie w Node, Vite i Vitest.
import { readFileSync, writeFileSync } from "node:fs";

const file = new URL("../packages/core/src/generated/mtarcza.js", import.meta.url);
const src = readFileSync(file, "utf8");
const from = 'import * as $protobuf from "protobufjs/minimal.js";';
// Dodatkowo wyłączamy Long: pole uint64 (valid_until_sec, merchant_timestamp_sec) ma być zwykłym `number`
// w runtime, zgodnie z wygenerowanym .d.ts (timestampy Unix mieszczą się w 2^53).
// Musi się wykonać PRZED definicją wiadomości, bo domyślne wartości pól liczone są przy ładowaniu modułu.
const to =
  'import $protobuf from "protobufjs/minimal.js";\n' +
  "$protobuf.util.Long = undefined;\n" +
  "$protobuf.configure();";

if (src.includes(to)) {
  console.log("[proto-postprocess] już poprawione");
} else if (!src.includes(from)) {
  console.error("[proto-postprocess] nie znaleziono importu protobufjs — sprawdź wersję pbjs");
  process.exit(1);
} else {
  writeFileSync(file, src.replace(from, to));
  console.log("[proto-postprocess] OK: default import protobufjs/minimal.js");
}
