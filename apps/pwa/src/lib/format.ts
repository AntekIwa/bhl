// Formatowanie i komunikaty po polsku i angielsku (UX dla seniora: proste zdania, bez żargonu).
import { ErrorCode, NotImplementedError, ProductCategory } from "@mtarcza/core";
import { ApiError } from "./api";
import { getLang, locale, t } from "./i18n";

const plnFormatters = {
  pl: new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  en: new Intl.NumberFormat("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
};

/** 4500 -> "45,00 PLN" (po angielsku "45.00 PLN") */
export function formatPln(grosze: number): string {
  return `${plnFormatters[getLang()].format(grosze / 100)} PLN`;
}

/** "45,5" | "45.50" | "45" -> 4550 | 4550 | 4500; null przy niepoprawnym wejściu. */
export function parsePlnToGrosze(input: string): number | null {
  const normalized = input.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const grosze = Math.round(Number(normalized) * 100);
  return Number.isSafeInteger(grosze) ? grosze : null;
}

export function formatDateTime(sec: number): string {
  return new Date(sec * 1000).toLocaleString(locale(), {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatTime(ms: number): string {
  return new Date(ms).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export const CATEGORY_LABELS: Record<number, string> = {
  [ProductCategory.CATEGORY_UNSPECIFIED]: "Inne",
  [ProductCategory.CATEGORY_WATER]: "Woda",
  [ProductCategory.CATEGORY_FOOD]: "Żywność",
  [ProductCategory.CATEGORY_MEDICINE]: "Leki",
  [ProductCategory.CATEGORY_PRESCRIPTION]: "e-Recepta",
};

export const CATEGORY_LABELS_EN: Record<number, string> = {
  [ProductCategory.CATEGORY_UNSPECIFIED]: "Other",
  [ProductCategory.CATEGORY_WATER]: "Water",
  [ProductCategory.CATEGORY_FOOD]: "Food",
  [ProductCategory.CATEGORY_MEDICINE]: "Medicine",
  [ProductCategory.CATEGORY_PRESCRIPTION]: "e-Prescription",
};

export function categoryLabel(category: number | null | undefined): string {
  const labels = getLang() === "en" ? CATEGORY_LABELS_EN : CATEGORY_LABELS;
  return labels[category ?? 0] ?? t("Inne", "Other");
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
  [ErrorCode.HANDOVER_LIMIT_EXCEEDED]: {
    title: "Limit zmian telefonu",
    hint: "Telefon można zmienić raz, dopóki poprzedni certyfikat jest ważny (do 7 dni). Spróbuj po jego wygaśnięciu lub zgłoś się do punktu obsługi.",
  },
  [ErrorCode.MALFORMED_FRAME]: {
    title: "Nieczytelny kod",
    hint: "To nie jest kod mTarczy. Zeskanuj ponownie.",
  },
};

export const ERROR_MESSAGES_EN: Record<ErrorCode, { title: string; hint: string }> = {
  [ErrorCode.INVALID_SIGNATURE]: {
    title: "Invalid signature",
    hint: "The code does not come from a trusted device or has been altered.",
  },
  [ErrorCode.EXPIRED_CERTIFICATE]: {
    title: "Certificate expired",
    hint: "The wallet or e-Prescription is no longer valid. Renew the certificate when the internet is back.",
  },
  [ErrorCode.MERCHANT_UNKNOWN]: {
    title: "Unknown point of sale",
    hint: "This terminal is not in the list of trusted points on this phone. Connect to the internet to download the current list (the terminal may have been activated recently), or do not pay here.",
  },
  [ErrorCode.NONCE_MISMATCH]: {
    title: "Code does not match this transaction",
    hint: "The customer showed a code for a different order. Create a new code and scan again.",
  },
  [ErrorCode.TX_LIMIT_EXCEEDED]: {
    title: "Amount too high",
    hint: "The limit for a single offline transaction has been exceeded.",
  },
  [ErrorCode.WALLET_LIMIT_EXCEEDED]: {
    title: "Not enough offline funds",
    hint: "The wallet limit for the blackout period has been exceeded.",
  },
  [ErrorCode.FORK_DETECTED]: {
    title: "Double spending detected",
    hint: "This wallet has already spent these funds in another shop. Transaction rejected, evidence saved for audit.",
  },
  [ErrorCode.RX_ALREADY_DISPENSED]: {
    title: "e-Prescription already dispensed",
    hint: "This e-Prescription was dispensed at another pharmacy. Do not hand out the medicine.",
  },
  [ErrorCode.ACTIVE_LEASE_CONFLICT]: {
    title: "Wallet active on another phone",
    hint: "Return the certificate on the previous device first (or wait 7 days).",
  },
  [ErrorCode.HANDOVER_LIMIT_EXCEEDED]: {
    title: "Phone change limit reached",
    hint: "You can change phones once while the previous certificate is still valid (up to 7 days). Try again after it expires or visit a service point.",
  },
  [ErrorCode.MALFORMED_FRAME]: {
    title: "Unreadable code",
    hint: "This is not an mTarcza code. Scan again.",
  },
};

/** Tytuł i wskazówka błędu w bieżącym języku. */
export function errorMessage(code: ErrorCode): { title: string; hint: string } {
  return (getLang() === "en" ? ERROR_MESSAGES_EN : ERROR_MESSAGES)[code];
}

/** Zamienia dowolny wyjątek na czytelny komunikat. */
export function describeError(err: unknown): string {
  if (err instanceof NotImplementedError) {
    return t(
      "Rdzeń protokołu (@mtarcza/core) nie jest jeszcze zaimplementowany — czeka na Strumień 1.",
      "The protocol core (@mtarcza/core) is not implemented yet.",
    );
  }
  if (err instanceof ApiError) {
    if (err.code) return `${errorMessage(err.code).title}. ${errorMessage(err.code).hint}`;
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
