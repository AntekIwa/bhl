import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node24",
  platform: "node",
  sourcemap: true,
  clean: true,
  // node:sqlite istnieje WYŁĄCZNIE z prefiksem `node:` — domyślnie tsup go obcina ("sqlite" -> ERR_MODULE_NOT_FOUND).
  removeNodeProtocol: false,
});
