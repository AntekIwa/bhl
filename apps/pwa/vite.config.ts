import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// Port Centrali — trzymany w zgodzie z SERVER_PORT z @mtarcza/core/constants.
const API_TARGET = "http://localhost:3001";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: null, // rejestracja SW w main.tsx (Strumień 2, moduł 16)
      includeAssets: ["icon.svg"],
      manifest: {
        name: "mTarcza — płatności i e-Recepty offline",
        short_name: "mTarcza",
        description: "Kryzysowy moduł mObywatela: płatności i e-Recepty bez prądu i internetu.",
        lang: "pl",
        display: "standalone",
        orientation: "portrait",
        background_color: "#000000",
        theme_color: "#000000",
        start_url: "/",
        icons: [{ src: "icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico,webmanifest,woff2}"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  resolve: {
    // Dev: @mtarcza/core prosto ze źródeł TS (warunek "development" w exports) — bez przebudowy core.
    conditions: ["development"],
  },
  optimizeDeps: {
    include: ["protobufjs", "protobufjs/minimal"],
  },
  server: {
    host: true,
    proxy: { "/api": { target: API_TARGET, changeOrigin: true } },
  },
  preview: {
    proxy: { "/api": { target: API_TARGET, changeOrigin: true } },
  },
  build: {
    target: "es2022",
  },
});
