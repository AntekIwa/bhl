import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ROLES_CHANGED_EVENT,
  STAFF_TOKEN_KEY,
  applyDemoFlagFromUrl,
  hasStaffSession,
  isDemoMode,
  notifyRolesChanged,
  visibleRoles,
} from "../src/lib/roles";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, String(v)),
  };
}

describe("lib/roles.ts", () => {
  let href: string;
  const replaceState = vi.fn((_state: unknown, _title: string, url: string) => {
    href = new URL(url, href).href;
  });
  const dispatchEvent = vi.fn();

  beforeEach(() => {
    href = "https://mtarcza.example/";
    replaceState.mockClear();
    dispatchEvent.mockClear();
    vi.stubGlobal("localStorage", memoryStorage());
    vi.stubGlobal("sessionStorage", memoryStorage());
    vi.stubGlobal("window", {
      get location() {
        return { href };
      },
      history: { state: null, replaceState },
      dispatchEvent,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("zwykły obywatel widzi tylko Klienta", () => {
    expect(visibleRoles({ demo: false, staffSession: false, activatedTerminals: 0 })).toEqual(["client"]);
  });

  it("Terminal tylko z aktywowanym punktem, Sztab tylko z sesją sztabu", () => {
    expect(visibleRoles({ demo: false, staffSession: false, activatedTerminals: 2 })).toEqual(["client", "terminal"]);
    expect(visibleRoles({ demo: false, staffSession: true, activatedTerminals: 0 })).toEqual(["client", "dashboard"]);
    expect(visibleRoles({ demo: false, staffSession: true, activatedTerminals: 1 })).toEqual([
      "client",
      "terminal",
      "dashboard",
    ]);
  });

  it("tryb demo pokazuje wszystkie role", () => {
    expect(visibleRoles({ demo: true, staffSession: false, activatedTerminals: 0 })).toEqual([
      "client",
      "terminal",
      "dashboard",
    ]);
  });

  it("?demo=1 włącza tryb demo na stałe i znika z adresu; ?demo=0 wyłącza", () => {
    expect(isDemoMode()).toBe(false);

    href = "https://mtarcza.example/terminal?demo=1&x=2#top";
    applyDemoFlagFromUrl();
    expect(isDemoMode()).toBe(true);
    expect(href).toBe("https://mtarcza.example/terminal?x=2#top");

    href = "https://mtarcza.example/";
    applyDemoFlagFromUrl(); // bez parametru: bez zmian
    expect(isDemoMode()).toBe(true);
    expect(replaceState).toHaveBeenCalledTimes(1);

    href = "https://mtarcza.example/?demo=0";
    applyDemoFlagFromUrl();
    expect(isDemoMode()).toBe(false);
    expect(href).toBe("https://mtarcza.example/");
  });

  it("sesja sztabu = token w sessionStorage; zmiana ról jest rozgłaszana", () => {
    expect(hasStaffSession()).toBe(false);
    sessionStorage.setItem(STAFF_TOKEN_KEY, "sztab-demo");
    expect(hasStaffSession()).toBe(true);

    vi.stubGlobal("Event", class {
      constructor(readonly type: string) {}
    });
    notifyRolesChanged();
    expect(dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: ROLES_CHANGED_EVENT }));
  });
});
