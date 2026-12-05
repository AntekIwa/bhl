// Etap 0: minimalny punkt wejścia, żeby szkielet się budował.
// Strumień 2 (feat/pwa-ui, moduł 16) zastępuje go: App.tsx z nawigacją Klient / Terminal / Sztab,
// rejestracja Service Workera (virtual:pwa-register) i theme.css.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { DEMO_MERCHANT_DIRECTORY } from "@mtarcza/core";
import { DashboardPage } from "./pages/DashboardPage";

function Placeholder() {
  return (
    <main style={{ padding: 24, fontFamily: "system-ui, sans-serif" }}>
      <h1>mTarcza</h1>
      <p>Szkielet Etapu 0 — {DEMO_MERCHANT_DIRECTORY.length} punktów w katalogu kluczy.</p>
      <DashboardPage />
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Placeholder />
  </StrictMode>,
);
