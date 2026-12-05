// Nawigacja między 3 rolami (moduł 16). Ścieżka URL = rola, więc każdą rolę można otworzyć
// w osobnej karcie / na osobnym telefonie (np. /terminal na telefonie kasjera, /dashboard na rzutniku).
// Offline działa dzięki navigateFallback Service Workera (każda ścieżka -> index.html).
// Zakładki zależą od roli urządzenia (lib/roles.ts): zwykły obywatel widzi tylko portfel, bez paska zakładek.
// /terminal i /dashboard działają zawsze z adresu (ekran aktywacji kasjera / logowanie sztabu).
import { useCallback, useEffect, useState } from "react";
import { NetworkBadge } from "./components/NetworkBadge";
import { ClientPage } from "./pages/ClientPage";
import { DashboardPage } from "./pages/DashboardPage";
import { TerminalPage } from "./pages/TerminalPage";
import { tryRefreshMerchantDirectory } from "./lib/trust";
import { ROLES_CHANGED_EVENT, hasStaffSession, isDemoMode, visibleRoles, type Role } from "./lib/roles";
import { listTerminalKeyIds } from "./storage/db";

const ROUTES: Record<Role, { path: string; label: string }> = {
  client: { path: "/", label: "Klient" },
  terminal: { path: "/terminal", label: "Terminal" },
  dashboard: { path: "/dashboard", label: "Sztab" },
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
  const [allowed, setAllowed] = useState<Role[]>(() =>
    visibleRoles({ demo, staffSession: hasStaffSession(), activatedTerminals: 0 }),
  );
  const refreshRoles = useCallback(async () => {
    let activatedTerminals = 0;
    try {
      activatedTerminals = (await listTerminalKeyIds()).length;
    } catch {
      /* IndexedDB niedostępne — tylko Klient */
    }
    setAllowed(visibleRoles({ demo, staffSession: hasStaffSession(), activatedTerminals }));
  }, [demo]);

  useEffect(() => {
    void refreshRoles();
    const onChange = () => void refreshRoles();
    window.addEventListener(ROLES_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(ROLES_CHANGED_EVENT, onChange);
  }, [refreshRoles]);

  // Bieżąca rola jest zawsze na pasku (np. kasjer przed aktywacją na /terminal).
  const tabs = (Object.keys(ROUTES) as Role[]).filter((r) => r === role || allowed.includes(r));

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
          <span className="brand-mark" aria-hidden="true">
            ⛨
          </span>
          <span>
            <span className="brand-name">mTarcza</span>
            <span className="brand-sub">moduł kryzysowy mObywatela</span>
          </span>
        </div>
        <div className="topbar-right">
          {demo && (
            <span className="demo-badge" title="Tryb prezentera: wyłącz adresem ?demo=0">
              DEMO
            </span>
          )}
          <NetworkBadge />
        </div>
      </header>
      {tabs.length > 1 && (
        <nav className="tabs" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }} aria-label="Rola">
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
              {ROUTES[r].label}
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
