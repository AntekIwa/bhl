import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyDemoFlagFromUrl, isDemoMode, visibleRoles } from "../src/lib/roles";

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

  beforeEach(() => {
    href = "https://mtarcza.example/";
    replaceState.mockClear();
    vi.stubGlobal("localStorage", memoryStorage());
    vi.stubGlobal("sessionStorage", memoryStorage());
    vi.stubGlobal("window", {
      get location() {
        return { href };
      },
      history: { state: null, replaceState },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("poza trybem demo każda rola widzi tylko siebie (bez linków do pozostałych)", () => {
    expect(visibleRoles(false, "client")).toEqual(["client"]);
    expect(visibleRoles(false, "terminal")).toEqual(["terminal"]);
    expect(visibleRoles(false, "dashboard")).toEqual(["dashboard"]);
  });

  it("tryb demo pokazuje wszystkie role", () => {
    expect(visibleRoles(true, "terminal")).toEqual(["client", "terminal", "dashboard"]);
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
});
