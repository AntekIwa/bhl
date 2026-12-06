// Punkt wejścia PWA (moduł 16): style OLED, rejestracja Service Workera (offline precache),
// prośba o trwały storage (ochrona rejestru sklepu przed czyszczeniem przez przeglądarkę).
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import { App } from "./App";
import { applyDemoFlagFromUrl } from "./lib/roles";
import { applyLangFromUrl } from "./lib/i18n";
import { requestPersistentStorage } from "./storage/db";
// Atkinson Hyperlegible Next: krój projektowany pod czytelność przy słabym wzroku; w paczce, więc działa offline.
import "@fontsource/atkinson-hyperlegible-next/latin-400.css";
import "@fontsource/atkinson-hyperlegible-next/latin-ext-400.css";
import "@fontsource/atkinson-hyperlegible-next/latin-700.css";
import "@fontsource/atkinson-hyperlegible-next/latin-ext-700.css";
import "@fontsource/atkinson-hyperlegible-next/latin-800.css";
import "@fontsource/atkinson-hyperlegible-next/latin-ext-800.css";
import "./styles/theme.css";

// ?demo=1 / ?demo=0 przed pierwszym renderem (tryb prezentera zapamiętany na urządzeniu).
applyDemoFlagFromUrl();
// ?lang=en / ?lang=pl, zapamiętany wybór języka i <html lang>.
applyLangFromUrl();

registerSW({
  immediate: true,
  onOfflineReady() {
    console.info("[mTarcza] Aplikacja gotowa do pracy offline");
  },
});

void requestPersistentStorage().then((persisted) => {
  if (!persisted) console.warn("[mTarcza] Storage nie jest trwały — zainstaluj aplikację na ekranie głównym");
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
