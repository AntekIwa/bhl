// ESLint (flat config) dla całego monorepo: TypeScript we wszystkich pakietach, reguły hooków Reacta w PWA.
// Formatowanie należy do Prettiera (.prettierrc.json), ESLint pilnuje tylko poprawności.
import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/dev-dist/**",
      "test-results/**",
      ".tunnel/**",
      "simulation/**",
      "docs/**",
      "packages/core/src/generated/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      // Prefiks `_` oznacza świadomie nieużywaną zmienną (np. przy wycinaniu pól z obiektu).
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_" },
      ],
    },
  },
  {
    files: ["apps/pwa/src/**/*.{ts,tsx}", "apps/pwa/test/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
    },
  },
);
