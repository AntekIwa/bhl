import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  dts: true,
  sourcemap: true,
  clean: true,
  target: "es2022",
  // protobufjs/minimal jest CJS — wbudowujemy go w bundle, żeby Node ESM nie gubił named exports.
  noExternal: ["protobufjs"],
});
