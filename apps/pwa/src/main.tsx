// Punkt wejścia PWA (moduł 16): style OLED, rejestracja Service Workera (offline precache),
// prośba o trwały storage (ochrona rejestru sklepu przed czyszczeniem przez przeglądarkę).
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import { App } from "./App";
import { requestPersistentStorage } from "./storage/db";
import "./styles/theme.css";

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
