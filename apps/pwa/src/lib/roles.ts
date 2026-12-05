// Widoczność ról w interfejsie. To NIE jest granica bezpieczeństwa: tę wyznacza Centrala (token sztabu,
// klucze aktywowanych terminali). Tu chodzi o to, żeby każda rola widziała tylko swój ekran:
// klient, kasjer i sztab nie mają linków do pozostałych ról — każdą otwiera się wyłącznie jej adresem
// (/, /terminal, /dashboard).
// Tryb demo (prezenter): wszystkie zakładki + panel ataków; włączany adresem ?demo=1, wyłączany ?demo=0.

export type Role = "client" | "terminal" | "dashboard";

const DEMO_KEY = "mtarcza.demo";
/** Token sztabu na czas sesji karty (DashboardPage). */
export const STAFF_TOKEN_KEY = "mtarcza.staff.token";

/** Zakładki na pasku: w trybie demo wszystkie role, poza nim tylko bieżąca (pasek jest wtedy ukryty). */
export function visibleRoles(demo: boolean, current: Role): Role[] {
  return demo ? ["client", "terminal", "dashboard"] : [current];
}

/** Czyta ?demo=1 / ?demo=0, zapamiętuje wybór na urządzeniu i usuwa parametr z paska adresu. */
export function applyDemoFlagFromUrl(): void {
  const url = new URL(window.location.href);
  const flag = url.searchParams.get("demo");
  if (flag === null) return;
  if (flag === "1" || flag === "true") localStorage.setItem(DEMO_KEY, "1");
  else localStorage.removeItem(DEMO_KEY);
  url.searchParams.delete("demo");
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
}

export function isDemoMode(): boolean {
  try {
    return localStorage.getItem(DEMO_KEY) === "1";
  } catch {
    return false;
  }
}
