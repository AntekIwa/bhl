// Kotwice zaufania offline: przypięty klucz CA z bundla (NIGDY z serwera — skompromitowany HTTP
// nie może podmienić głównego klucza zaufania) + pre-loaded katalog kluczy terminali z IndexedDB.
import { CA_PUBKEY_B64URL, buildTrustAnchors, importJwkKeyPair, type DemoMerchant, type TrustAnchors } from "@mtarcza/core";
import type { MerchantContext } from "@mtarcza/core";
import { loadMerchantDirectory } from "../storage/db";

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

const merchantCtxCache = new Map<number, Promise<MerchantContext>>();

/** Kontekst podpisu terminala z deterministycznego klucza demo (seed.ts). */
export function getMerchantContext(merchant: DemoMerchant): Promise<MerchantContext> {
  let ctx = merchantCtxCache.get(merchant.merchantId);
  if (!ctx) {
    ctx = importJwkKeyPair(merchant.privateKeyJwk).then((kp) => ({
      merchantId: merchant.merchantId,
      districtId: merchant.districtId,
      privateKey: kp.privateKey,
    }));
    ctx.catch(() => merchantCtxCache.delete(merchant.merchantId));
    merchantCtxCache.set(merchant.merchantId, ctx);
  }
  return ctx;
}
