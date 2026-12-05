// Formatowanie i komunikaty po polsku (UX dla seniora: proste zdania, bez żargonu).
import { ErrorCode, NotImplementedError, ProductCategory } from "@mtarcza/core";
import { ApiError } from "./api";

const plnFormatter = new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 4500 -> "45,00 PLN" */
export function formatPln(grosze: number): string {
  return `${plnFormatter.format(grosze / 100)} PLN`;
}

/** "45,5" | "45.50" | "45" -> 4550 | 4550 | 4500; null przy niepoprawnym wejściu. */
export function parsePlnToGrosze(input: string): number | null {
  const normalized = input.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const grosze = Math.round(Number(normalized) * 100);
  return Number.isSafeInteger(grosze) ? grosze : null;
}

export function formatDateTime(sec: number): string {
  return new Date(sec * 1000).toLocaleString("pl-PL", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatTime(ms: number): string {
  return new Date(ms).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export const CATEGORY_LABELS: Record<number, string> = {
  [ProductCategory.CATEGORY_UNSPECIFIED]: "Inne",
  [ProductCategory.CATEGORY_WATER]: "Woda",
  [ProductCategory.CATEGORY_FOOD]: "Żywność",
  [ProductCategory.CATEGORY_MEDICINE]: "Leki",
  [ProductCategory.CATEGORY_PRESCRIPTION]: "e-Recepta",
};

export function categoryLabel(category: number | null | undefined): string {
  return CATEGORY_LABELS[category ?? 0] ?? "Inne";
}

/** Krótki tytuł + wyjaśnienie dla ekranu błędu. */
export const ERROR_MESSAGES: Record<ErrorCode, { title: string; hint: string }> = {
  [ErrorCode.INVALID_SIGNATURE]: {
    title: "Niepoprawny podpis",
    hint: "Kod nie pochodzi z zaufanego urządzenia albo został zmieniony.",
  },
  [ErrorCode.EXPIRED_CERTIFICATE]: {
    title: "Certyfikat wygasł",
    hint: "Ważność portfela lub e-Recepty minęła. Odnów certyfikat, gdy wróci internet.",
  },
  [ErrorCode.MERCHANT_UNKNOWN]: {
    title: "Nieznany punkt",
    hint: "Tego terminala nie ma w katalogu zaufanych punktów na tym telefonie. Połącz się z siecią, żeby pobrać aktualny katalog (terminal mógł zostać aktywowany niedawno), albo nie płać w tym punkcie.",
  },
  [ErrorCode.NONCE_MISMATCH]: {
    title: "Kod nie pasuje do tej transakcji",
    hint: "Klient pokazał kod dla innego zamówienia. Wystaw nowy kod i zeskanujcie ponownie.",
  },
  [ErrorCode.TX_LIMIT_EXCEEDED]: {
    title: "Za wysoka kwota",
    hint: "Przekroczono limit jednej transakcji offline.",
  },
  [ErrorCode.WALLET_LIMIT_EXCEEDED]: {
    title: "Brak środków offline",
    hint: "Przekroczono limit portfela na czas blackoutu.",
  },
  [ErrorCode.FORK_DETECTED]: {
    title: "Wykryto podwójne wydanie",
    hint: "Ten portfel wydał już te środki w innym sklepie. Transakcja odrzucona, dowód zapisany do audytu.",
  },
  [ErrorCode.RX_ALREADY_DISPENSED]: {
    title: "e-Recepta już zrealizowana",
    hint: "Ta e-Recepta została wydana w innej aptece. Nie wydawaj leku.",
  },
  [ErrorCode.ACTIVE_LEASE_CONFLICT]: {
    title: "Portfel aktywny na innym telefonie",
    hint: "Najpierw zwróć certyfikat na poprzednim urządzeniu (lub odczekaj 7 dni).",
  },
  [ErrorCode.MALFORMED_FRAME]: {
    title: "Nieczytelny kod",
    hint: "To nie jest kod mTarczy. Zeskanuj ponownie.",
  },
};

/** Zamienia dowolny wyjątek na czytelny komunikat. */
export function describeError(err: unknown): string {
  if (err instanceof NotImplementedError) {
    return "Rdzeń protokołu (@mtarcza/core) nie jest jeszcze zaimplementowany — czeka na Strumień 1.";
  }
  if (err instanceof ApiError) {
    if (err.code) return `${ERROR_MESSAGES[err.code].title}. ${ERROR_MESSAGES[err.code].hint}`;
    return err.message;
  }
  if (err instanceof Error) return err.message;
  return String(err);
}

/** Surowy rozmiar ramki z tekstu QR (`MT1:` + Base64url bez paddingu) — bez dekodowania. */
export function qrTextRawBytes(qrText: string, prefixLength = 4): number {
  return Math.floor(((qrText.length - prefixLength) * 3) / 4);
}

/** Rozmiar bajtów zakodowanych w Base64url (bez paddingu). */
export function b64UrlRawBytes(b64url: string | null | undefined): number {
  return b64url ? Math.floor((b64url.length * 3) / 4) : 0;
}
