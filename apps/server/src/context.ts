import type { DatabaseSync } from "node:sqlite";
import type { MerchantDirectoryEntry, TrustAnchors } from "@mtarcza/core";
import type { CertificateAuthority } from "./crypto/ca.js";

/** Wspólne zależności tras (wstrzykiwane — testy podmieniają bazę i zegar). */
export interface AppContext {
  db: DatabaseSync;
  ca: CertificateAuthority;
  trust: TrustAnchors;
  directory: ReadonlyMap<number, MerchantDirectoryEntry>;
  /** Sekundy Unix. */
  now: () => number;
}

/** Jednolity format błędu JSON: { code, message } (PWA czyta `code`). */
export function errorBody(code: string, message: string) {
  return { code, message };
}
