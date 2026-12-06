// Nawigacja między 3 rolami (moduł 16). Ścieżka URL = rola, więc każdą rolę można otworzyć
// w osobnej karcie / na osobnym telefonie (np. /terminal na telefonie kasjera, /dashboard na rzutniku).
// Offline działa dzięki navigateFallback Service Workera (każda ścieżka -> index.html).
// Poza trybem demo nie ma paska zakładek (lib/roles.ts): klient, terminal i sztab nie linkują do siebie
// nawzajem — każdą rolę otwiera się wyłącznie jej adresem.
import { useEffect, useState } from "react";
import { NetworkBadge } from "./components/NetworkBadge";
import { ClientPage } from "./pages/ClientPage";
import { DashboardPage } from "./pages/DashboardPage";
import { TerminalPage } from "./pages/TerminalPage";
import { tryRefreshMerchantDirectory } from "./lib/trust";
import { isDemoMode, visibleRoles, type Role } from "./lib/roles";
import { setLang, t, useLang } from "./lib/i18n";

/** Co ile odświeżać katalog terminali, gdy jest sieć (np. punkt aktywowany przed chwilą). */
const DIRECTORY_REFRESH_MS = 60_000;

const ROUTES: Record<Role, { path: string; label: () => string }> = {
  client: { path: "/", label: () => t("Klient", "Customer") },
  terminal: { path: "/terminal", label: () => "Terminal" },
  dashboard: { path: "/dashboard", label: () => t("Sztab", "Crisis staff") },
};

function TabIcon({ role }: { role: Role }) {
  if (role === "client") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M7 3a1 1 0 0 0-1 1v.25h12V4a1 1 0 0 0-1-1H7ZM4 6.5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v.25H4V6.5ZM2 12c0-1.4 0-2.1.27-2.64A2.5 2.5 0 0 1 3.37 8.27C3.9 8 4.6 8 6 8h12c1.4 0 2.1 0 2.63.27.47.24.86.62 1.1 1.1C22 9.9 22 10.6 22 12v6c0 1.4 0 2.1-.27 2.64a2.5 2.5 0 0 1-1.1 1.09C20.1 22 19.4 22 18 22H6c-1.4 0-2.1 0-2.64-.27a2.5 2.5 0 0 1-1.09-1.1C2 20.1 2 19.4 2 18v-6Z"
          fill="currentColor"
        />
      </svg>
    );
  }
  if (role === "terminal") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M3.25 6v1.63a.62.62 0 1 1-1.25 0V7c0-.41 0-.74.01-1 .01-.33.03-.57.07-.78a4 4 0 0 1 3.14-3.14c.21-.04.45-.06.78-.07.26-.01.59-.01 1-.01h.63a.62.62 0 1 1 0 1.25H6A2.75 2.75 0 0 0 3.25 6Zm0 12v-1.63a.62.62 0 1 0-1.25 0V17c0 .41 0 .74.01 1 .01.33.03.57.07.78a4 4 0 0 0 3.14 3.14c.21.04.45.06.78.07.26.01.59.01 1 .01h.63a.62.62 0 1 0 0-1.25H6A2.75 2.75 0 0 1 3.25 18ZM21.99 6c.01.26.01.59.01 1v.63a.62.62 0 1 1-1.25 0V6A2.75 2.75 0 0 0 18 3.25h-1.63a.62.62 0 1 1 0-1.25H17c.41 0 .74 0 1 .01.33.01.57.03.78.07a4 4 0 0 1 3.14 3.14c.04.21.06.45.07.78ZM20.75 18v-1.63a.62.62 0 1 1 1.25 0V17c0 .41 0 .74-.01 1a4 4 0 0 1-3.21 3.92c-.21.04-.45.06-.78.07-.26.01-.59.01-1 .01h-.63a.62.62 0 1 1 0-1.25H18A2.75 2.75 0 0 0 20.75 18ZM7 7.5A1.5 1.5 0 0 1 8.5 6h2A1.5 1.5 0 0 1 12 7.5v2a1.5 1.5 0 0 1-1.5 1.5h-2A1.5 1.5 0 0 1 7 9.5v-2Zm7 0A1.5 1.5 0 0 1 15.5 6h2A1.5 1.5 0 0 1 19 7.5v2a1.5 1.5 0 0 1-1.5 1.5h-2A1.5 1.5 0 0 1 14 9.5v-2Zm-7 7A1.5 1.5 0 0 1 8.5 13h2a1.5 1.5 0 0 1 1.5 1.5v2a1.5 1.5 0 0 1-1.5 1.5h-2A1.5 1.5 0 0 1 7 16.5v-2Zm7.5-1.5h2v2h-2v-2Zm2 2.5h2v2h-2v-2Zm-2 2h2v2h-2v-2Z"
          fill="currentColor"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 20h16v-2H4v2Zm2-4h3V9H6v7Zm5 0h3V5h-3v11Zm5 0h3v-4h-3v4Z" fill="currentColor" />
    </svg>
  );
}

function roleFromLocation(): Role {
  // Obsługa zarówno ścieżki (/terminal), jak i hasha (#/terminal) — np. przy hostingu statycznym.
  const raw = (window.location.hash.startsWith("#/") ? window.location.hash.slice(1) : window.location.pathname)
    .replace(/\/+$/, "")
    .toLowerCase();
  if (raw === "/terminal") return "terminal";
  if (raw === "/dashboard" || raw === "/sztab") return "dashboard";
  return "client";
}

export function App() {
  const [role, setRole] = useState<Role>(roleFromLocation);
  // Przełączenie języka przerysowuje całe drzewo (teksty czytają bieżący język przy renderze).
  const lang = useLang();

  // Katalog kluczy aktywowanych terminali: pobierany, gdy jest sieć, i trzymany offline w IndexedDB.
  // Odświeżany także okresowo i po powrocie do aplikacji, bo zdarzenie `online` przychodzi tylko przy
  // zmianie stanu sieci: aplikacja otwarta od dawna nie poznałaby terminali aktywowanych w międzyczasie.
  useEffect(() => {
    const refresh = () => {
      if (navigator.onLine && document.visibilityState === "visible") void tryRefreshMerchantDirectory();
    };
    refresh();
    const id = window.setInterval(refresh, DIRECTORY_REFRESH_MS);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  useEffect(() => {
    const onPop = () => setRole(roleFromLocation());
    window.addEventListener("popstate", onPop);
    window.addEventListener("hashchange", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("hashchange", onPop);
    };
  }, []);

  const [demo] = useState(isDemoMode);
  const tabs = visibleRoles(demo, role);

  function navigate(next: Role) {
    if (next === role) return;
    window.history.pushState(null, "", ROUTES[next].path);
    setRole(next);
    window.scrollTo(0, 0);
  }

  return (
    <div className={`app role-${role}`}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-emblem" aria-hidden="true">
            <svg className="brand-mark" viewBox="0 0 32 32">
              <path
                d="M16 3 26 7v8c0 6.4-4.3 11.4-10 13.5C10.3 26.4 6 21.4 6 15V7Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <path
                d="M11.5 15.5 14.6 18.6 20.5 12.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span>
            <span className="brand-name">mTarcza</span>
            <span className="brand-sub">{t("mObywatel · tryb kryzysowy", "mObywatel crisis module")}</span>
          </span>
        </div>
        <div className="topbar-right">
          {demo && (
            <span
              className="demo-badge"
              title={t("Tryb prezentera: wyłącz adresem ?demo=0", "Presenter mode: turn off with ?demo=0")}
            >
              DEMO
            </span>
          )}
          <button
            type="button"
            className="lang-toggle"
            lang={lang === "pl" ? "en" : "pl"}
            aria-label={lang === "pl" ? "Switch to English" : "Przełącz na polski"}
            onClick={() => setLang(lang === "pl" ? "en" : "pl")}
          >
            {lang === "pl" ? "EN" : "PL"}
          </button>
          <NetworkBadge />
        </div>
      </header>
      {tabs.length > 1 && (
        <nav
          className="tabs"
          style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}
          aria-label={t("Rola", "Role")}
        >
          {tabs.map((r) => (
            <a
              key={r}
              href={ROUTES[r].path}
              className={r === role ? "tab active" : "tab"}
              aria-current={r === role ? "page" : undefined}
              onClick={(e) => {
                e.preventDefault();
                navigate(r);
              }}
            >
              <TabIcon role={r} />
              <span>{ROUTES[r].label()}</span>
            </a>
          ))}
        </nav>
      )}
      <main className="content">
        {role === "client" && <ClientPage />}
        {role === "terminal" && <TerminalPage />}
        {role === "dashboard" && <DashboardPage />}
      </main>
    </div>
  );
}
