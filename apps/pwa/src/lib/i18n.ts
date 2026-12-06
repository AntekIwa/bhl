// Język interfejsu: polski (domyślny) i angielski — np. dla cudzoziemców i służb z innych krajów.
// Bez biblioteki i bez kluczy: każdy tekst stoi w kodzie w obu językach, `t("Wróć", "Back")`.
// Wybór zapamiętany na urządzeniu; ?lang=en / ?lang=pl w adresie (np. kod QR z linkiem na plakacie).
// Domyślnie zawsze polski, niezależnie od języka przeglądarki: to moduł mObywatela.
import { useSyncExternalStore } from "react";

export type Lang = "pl" | "en";

export const LANG_KEY = "mtarcza.lang";

function readStored(): Lang {
  try {
    return localStorage.getItem(LANG_KEY) === "en" ? "en" : "pl";
  } catch {
    return "pl";
  }
}

let current: Lang = typeof window === "undefined" ? "pl" : readStored();
const listeners = new Set<() => void>();

export function getLang(): Lang {
  return current;
}

export function setLang(next: Lang): void {
  current = next;
  try {
    if (next === "en") localStorage.setItem(LANG_KEY, "en");
    else localStorage.removeItem(LANG_KEY);
  } catch {
    /* tryb prywatny: wybór tylko do zamknięcia karty */
  }
  if (typeof document !== "undefined") document.documentElement.lang = next;
  for (const l of listeners) l();
}

/** Czyta ?lang=en / ?lang=pl, zapamiętuje wybór i usuwa parametr z paska adresu. */
export function applyLangFromUrl(): void {
  const url = new URL(window.location.href);
  const flag = url.searchParams.get("lang");
  if (flag !== null) {
    url.searchParams.delete("lang");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    setLang(flag.toLowerCase() === "en" ? "en" : "pl");
  } else if (typeof document !== "undefined") {
    document.documentElement.lang = current;
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Bieżący język; komponent przerysowuje się po przełączeniu. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, () => "pl");
}

/** Tekst w bieżącym języku. */
export function t(pl: string, en: string): string {
  return current === "en" ? en : pl;
}

/** Locale do Intl (daty, kwoty). */
export function locale(): string {
  return current === "en" ? "en-GB" : "pl-PL";
}

const pluralRules = {
  pl: new Intl.PluralRules("pl-PL"),
  en: new Intl.PluralRules("en-GB"),
};

/** Odmiana liczebników PL (1 / few / many) oraz EN (one / other). */
export function plural(count: number, plOne: string, plFew: string, plMany: string, enOne: string, enOther: string): string {
  const cat = pluralRules[current].select(count);
  if (current === "en") return cat === "one" ? enOne : enOther;
  if (cat === "one") return plOne;
  if (cat === "few") return plFew;
  return plMany;
}
