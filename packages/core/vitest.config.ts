import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Środowisko node zapewnia natywny globalThis.crypto.subtle (Node >= 24).
    environment: "node",
    include: ["test/**/*.test.ts"],
  },
});
