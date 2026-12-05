// Widoczność ról w interfejsie. To NIE jest granica bezpieczeństwa: tę wyznacza Centrala (token sztabu,
// klucze aktywowanych terminali). Tu chodzi o to, żeby zwykły obywatel widział tylko swój portfel.
//   Klient   — zawsze
//   Terminal — urządzenie z co najmniej jednym aktywowanym punktem
//   Sztab    — zalogowana sesja sztabu w tej karcie
// Tryb demo (prezenter): wszystkie zakładki + panel ataków; włączany adresem ?demo=1, wyłączany ?demo=0.

export type Role = "client" | "terminal" | "dashboard";

const DEMO_KEY = "mtarcza.demo";
/** Token sztabu na czas sesji karty (DashboardPage). */
export const STAFF_TOKEN_KEY = "mtarcza.staff.token";
/** Zdarzenie: zmieniła się aktywacja terminala lub sesja sztabu. */
export const ROLES_CHANGED_EVENT = "mtarcza:roles-changed";

export interface RoleContext {
  demo: boolean;
  staffSession: boolean;
  activatedTerminals: number;
}

export function visibleRoles({ demo, staffSession, activatedTerminals }: RoleContext): Role[] {
  if (demo) return ["client", "terminal", "dashboard"];
  const roles: Role[] = ["client"];
  if (activatedTerminals > 0) roles.push("terminal");
  if (staffSession) roles.push("dashboard");
  return roles;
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

export function hasStaffSession(): boolean {
  try {
    return sessionStorage.getItem(STAFF_TOKEN_KEY) !== null;
  } catch {
    return false;
  }
}

export function notifyRolesChanged(): void {
  window.dispatchEvent(new Event(ROLES_CHANGED_EVENT));
}
