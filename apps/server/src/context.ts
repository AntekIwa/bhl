import type { DatabaseSync } from "node:sqlite";
import type { DemoMerchant, TrustAnchors } from "@mtarcza/core";
import type { CertificateAuthority } from "./crypto/ca.js";

/** Wspólne zależności tras (wstrzykiwane — testy podmieniają bazę i zegar). */
export interface AppContext {
  db: DatabaseSync;
  ca: CertificateAuthority;
  /** Kotwice zaufania: CA + klucze AKTYWOWANYCH terminali. Podmieniane po każdej aktywacji (reloadTrust). */
  trust: TrustAnchors;
  /** Metadane wszystkich punktów (nazwa, dzielnica, typ) — także tych jeszcze nieaktywowanych. */
  directory: ReadonlyMap<number, DemoMerchant>;
  /** Przeładowuje `trust` z tabeli merchant_keys. */
  reloadTrust: () => Promise<void>;
  /** Sekundy Unix. */
  now: () => number;
}

/** Jednolity format błędu JSON: { code, message } (PWA czyta `code`). */
export function errorBody(code: string, message: string) {
  return { code, message };
}
