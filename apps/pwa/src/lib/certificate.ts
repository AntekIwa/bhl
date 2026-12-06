// Ważność 7-dniowego certyfikatu portfela: kiedy przypominać o odnowieniu.
// Odnowienie na tym samym telefonie nie wymaga zwrotu (Centrala akceptuje ten sam klucz urządzenia),
// ale wymaga internetu — dlatego przypominamy z wyprzedzeniem, póki sieć jeszcze jest.
import { t } from "./i18n";

/** Od tylu sekund przed końcem ważności klient widzi przypomnienie o odnowieniu. */
export const RENEW_REMINDER_SEC = 48 * 3600;

export interface CertificateStatus {
  kind: "ok" | "expiring" | "expired";
  secondsLeft: number;
}

export function certificateStatus(validUntilSec: number, nowSec: number): CertificateStatus {
  const secondsLeft = validUntilSec - nowSec;
  if (secondsLeft <= 0) return { kind: "expired", secondsLeft: 0 };
  if (secondsLeft <= RENEW_REMINDER_SEC) return { kind: "expiring", secondsLeft };
  return { kind: "ok", secondsLeft };
}

/** 183 600 s -> „2 dni 3 h” / „2 days 3 h”; poniżej doby godziny i minuty. */
export function formatRemaining(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const days = Math.floor(s / 86_400);
  const hours = Math.floor((s % 86_400) / 3_600);
  const minutes = Math.floor((s % 3_600) / 60);
  if (days > 0) {
    const d = days === 1 ? t("1 dzień", "1 day") : t(`${days} dni`, `${days} days`);
    return hours > 0 ? `${d} ${hours} h` : d;
  }
  if (hours > 0) return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`;
  return `${Math.max(1, minutes)} min`;
}
