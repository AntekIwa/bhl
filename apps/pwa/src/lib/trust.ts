// Kotwice zaufania offline: przypięty klucz CA z bundla (NIGDY z serwera — skompromitowany HTTP
// nie może podmienić głównego klucza zaufania) + katalog kluczy aktywowanych terminali, pobierany
// z Centrali, gdy jest sieć, i trzymany w IndexedDB na czas blackoutu.
//
// Klucz prywatny terminala powstaje na tym urządzeniu przy aktywacji (extractable: false); w kodzie
// aplikacji nie ma żadnych kluczy prywatnych.
import {
  CA_PUBKEY_B64URL,
  buildTrustAnchors,
  exportRawPubKey,
  generateDeviceKeyPair,
  toBase64Url,
  type DemoMerchant,
  type MerchantContext,
  type TrustAnchors,
} from "@mtarcza/core";
import { t } from "./i18n";
import { enrollMerchant, fetchMerchantDirectory } from "./api";
import { loadMerchantDirectory, loadTerminalKey, saveMerchantDirectory, saveTerminalKey } from "../storage/db";

let trustPromise: Promise<TrustAnchors> | null = null;

export function getTrustAnchors(): Promise<TrustAnchors> {
  trustPromise ??= loadMerchantDirectory()
    .then((dir) => buildTrustAnchors(CA_PUBKEY_B64URL, dir))
    .catch((err: unknown) => {
      trustPromise = null; // pozwól na ponowną próbę
      throw err;
    });
  return trustPromise;
}

/**
 * Pobiera aktualny katalog z Centrali i zapisuje go na czas blackoutu. Wywoływane przy starcie aplikacji,
 * po powrocie sieci, przy pobraniu certyfikatu i po aktywacji terminala. Rzuca, gdy Centrala niedostępna.
 */
export async function refreshMerchantDirectory(): Promise<number> {
  const { merchants } = await fetchMerchantDirectory();
  await saveMerchantDirectory(merchants);
  trustPromise = null;
  return merchants.length;
}

/** Jak refreshMerchantDirectory, ale bez błędu offline (zostaje ostatni zapisany katalog). */
export async function tryRefreshMerchantDirectory(): Promise<void> {
  try {
    await refreshMerchantDirectory();
  } catch {
    /* offline albo Centrala niedostępna */
  }
}

export class TerminalNotActivatedError extends Error {
  constructor(readonly merchantId: number) {
    super(
      t(
        `Terminal punktu ${merchantId} nie jest aktywowany na tym urządzeniu`,
        `The terminal of point ${merchantId} is not activated on this device`,
      ),
    );
    this.name = "TerminalNotActivatedError";
  }
}

const merchantCtxCache = new Map<number, Promise<MerchantContext>>();

/** Kontekst podpisu terminala z klucza zapisanego przy aktywacji. */
export function getMerchantContext(merchant: DemoMerchant): Promise<MerchantContext> {
  let ctx = merchantCtxCache.get(merchant.merchantId);
  if (!ctx) {
    ctx = loadTerminalKey(merchant.merchantId).then((rec) => {
      if (!rec) throw new TerminalNotActivatedError(merchant.merchantId);
      return { merchantId: merchant.merchantId, districtId: merchant.districtId, privateKey: rec.privateKey };
    });
    ctx.catch(() => merchantCtxCache.delete(merchant.merchantId));
    merchantCtxCache.set(merchant.merchantId, ctx);
  }
  return ctx;
}

/**
 * Aktywacja terminala: para kluczy na urządzeniu, rejestracja klucza publicznego kodem ze sztabu,
 * zapis klucza prywatnego (nieeksportowalnego) i odświeżenie katalogu.
 */
export async function activateTerminal(merchant: DemoMerchant, activationCode: string): Promise<void> {
  const keys = await generateDeviceKeyPair();
  const publicKeyRawB64Url = toBase64Url(await exportRawPubKey(keys.publicKey));
  const res = await enrollMerchant({
    merchantId: merchant.merchantId,
    activationCode,
    pubkeyB64Url: publicKeyRawB64Url,
  });
  await saveTerminalKey({
    merchantId: merchant.merchantId,
    privateKey: keys.privateKey,
    publicKeyRawB64Url,
    enrolledAtSec: res.enrolledAtSec,
  });
  merchantCtxCache.delete(merchant.merchantId);
  await tryRefreshMerchantDirectory();
}
