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

const ROUTES: Record<Role, { path: string; label: () => string }> = {
  client: { path: "/", label: () => t("Klient", "Customer") },
  terminal: { path: "/terminal", label: () => "Terminal" },
  dashboard: { path: "/dashboard", label: () => t("Sztab", "Crisis staff") },
};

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
  useEffect(() => {
    void tryRefreshMerchantDirectory();
    const onOnline = () => void tryRefreshMerchantDirectory();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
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
          <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
            <path
              d="M16 3 26 7v8c0 6.4-4.3 11.4-10 13.5C10.3 26.4 6 21.4 6 15V7Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <path d="M11.5 15.5 14.6 18.6 20.5 12.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>
            <span className="brand-name">mTarcza</span>
            <span className="brand-sub">{t("moduł kryzysowy mObywatela", "mObywatel crisis module")}</span>
          </span>
        </div>
        <div className="topbar-right">
          {demo && (
            <span className="demo-badge" title={t("Tryb prezentera: wyłącz adresem ?demo=0", "Presenter mode: turn off with ?demo=0")}>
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
        <nav className="tabs" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }} aria-label={t("Rola", "Role")}>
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
              {ROUTES[r].label()}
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
