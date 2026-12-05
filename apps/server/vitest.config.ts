import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // @mtarcza/core prosto ze źródeł TS (bez wcześniejszego build core).
    conditions: ["development"],
  },
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
  },
});
