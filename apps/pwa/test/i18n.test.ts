import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorCode, ProductCategory } from "@mtarcza/core";
import { LANG_KEY, applyLangFromUrl, getLang, locale, setLang, t } from "../src/lib/i18n";
import { ERROR_MESSAGES, ERROR_MESSAGES_EN, categoryLabel, errorMessage, formatPln } from "../src/lib/format";
import { RENEW_REMINDER_SEC, certificateStatus, formatRemaining } from "../src/lib/certificate";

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

describe("lib/i18n.ts (polski domyślnie, angielski na żądanie)", () => {
  let href: string;
  const replaceState = vi.fn((_state: unknown, _title: string, url: string) => {
    href = new URL(url, href).href;
  });

  beforeEach(() => {
    href = "https://mtarcza.example/";
    vi.stubGlobal("localStorage", memoryStorage());
    vi.stubGlobal("window", {
      get location() {
        return { href };
      },
      history: { state: null, replaceState },
    });
  });

  afterEach(() => {
    setLang("pl");
    vi.unstubAllGlobals();
  });

  it("domyślnie polski; przełączenie zmienia teksty, locale i jest zapamiętane", () => {
    expect(getLang()).toBe("pl");
    expect(t("Wróć", "Back")).toBe("Wróć");
    expect(locale()).toBe("pl-PL");

    setLang("en");
    expect(t("Wróć", "Back")).toBe("Back");
    expect(locale()).toBe("en-GB");
    expect(localStorage.getItem(LANG_KEY)).toBe("en");

    setLang("pl");
    expect(localStorage.getItem(LANG_KEY)).toBeNull();
  });

  it("?lang=en włącza angielski i znika z adresu; ?lang=pl wraca do polskiego", () => {
    href = "https://mtarcza.example/terminal?lang=en&x=1#top";
    applyLangFromUrl();
    expect(getLang()).toBe("en");
    expect(href).toBe("https://mtarcza.example/terminal?x=1#top");

    href = "https://mtarcza.example/?lang=pl";
    applyLangFromUrl();
    expect(getLang()).toBe("pl");
  });

  it("kwoty, kategorie i komunikaty błędów w obu językach", () => {
    expect(formatPln(4500)).toBe("45,00 PLN");
    expect(categoryLabel(ProductCategory.CATEGORY_WATER)).toBe("Woda");

    setLang("en");
    expect(formatPln(4500)).toBe("45.00 PLN");
    expect(categoryLabel(ProductCategory.CATEGORY_WATER)).toBe("Water");
    expect(categoryLabel(999)).toBe("Other");
    for (const code of Object.values(ErrorCode)) {
      const en = ERROR_MESSAGES_EN[code];
      expect(en.title.length, `Brak tłumaczenia ${code}`).toBeGreaterThan(0);
      expect(en.title).not.toBe(ERROR_MESSAGES[code].title);
      expect(errorMessage(code)).toBe(en);
    }
  });
});

describe("lib/certificate.ts (przypomnienie o ważności)", () => {
  afterEach(() => setLang("pl"));

  it("ważny -> ok, ≤ 48 h -> przypomnienie, po terminie -> wygasł", () => {
    const now = 1_800_000_000;
    expect(certificateStatus(now + 7 * 86_400, now)).toEqual({ kind: "ok", secondsLeft: 7 * 86_400 });
    expect(certificateStatus(now + RENEW_REMINDER_SEC + 1, now).kind).toBe("ok");
    expect(certificateStatus(now + RENEW_REMINDER_SEC, now).kind).toBe("expiring");
    expect(certificateStatus(now + 60, now)).toEqual({ kind: "expiring", secondsLeft: 60 });
    expect(certificateStatus(now, now)).toEqual({ kind: "expired", secondsLeft: 0 });
    expect(certificateStatus(now - 3_600, now)).toEqual({ kind: "expired", secondsLeft: 0 });
  });

  it("pozostały czas po polsku i angielsku", () => {
    expect(formatRemaining(6 * 86_400 + 5 * 3_600)).toBe("6 dni 5 h");
    expect(formatRemaining(86_400)).toBe("1 dzień");
    expect(formatRemaining(3 * 3_600 + 20 * 60)).toBe("3 h 20 min");
    expect(formatRemaining(30)).toBe("1 min");
    setLang("en");
    expect(formatRemaining(2 * 86_400 + 3_600)).toBe("2 days 1 h");
    expect(formatRemaining(86_400)).toBe("1 day");
  });
});
