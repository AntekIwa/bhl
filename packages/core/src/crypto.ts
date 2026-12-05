// Natywna kryptografia Web Crypto (ECDSA P-256 + SHA-256, klucze 65 B "raw", podpisy 64 B P1363).
// Etap 0: ZAMROŻONE SYGNATURY + zaślepki. Implementuje Strumień 1 (feat/core-crypto), moduł 8.
//
// Używa wyłącznie globalThis.crypto.subtle — identycznie w Chrome/Safari i Node >= 24.
//
// Uwaga TS 5.9: `Uint8Array` (= Uint8Array<ArrayBufferLike>) nie jest przypisywalny do `BufferSource`
// w subtle.sign/verify/digest/importKey. Bajty z protobufjs (subarray bufora) należy skopiować:
// `new Uint8Array(bytes)` daje Uint8Array<ArrayBuffer> — przy okazji odcina offset współdzielonego bufora.

import type { MerchantDirectoryEntry, Result } from "./types.js";
import type { PayloadType, SignedEnvelope } from "./proto.js";
import { notImplemented } from "./stub.js";

/** JWK pary P-256 z polem `d` (np. DemoKeyJwk z seed.ts). */
export type PrivateJwk = JsonWebKey & { kty: "EC"; crv: "P-256"; d: string };

/**
 * Kotwice zaufania do weryfikacji kopert offline.
 * - PAYLOAD_WALLET_CERT, PAYLOAD_RX_CERT  -> wyłącznie `caPubKey` (signer_id musi być 0).
 * - PAYLOAD_GOSSIP_BATCH, PAYLOAD_PAYMENT_REQUEST, PAYLOAD_SYNC_UPLOAD -> klucz terminala z katalogu po signer_id.
 * - PAYLOAD_PAYMENT_RECEIPT -> klucz klienta przekazany jawnie (`clientPubKey`, z WalletCertificate).
 */
export interface TrustAnchors {
  caPubKey: CryptoKey;
  merchants: ReadonlyMap<number, { entry: MerchantDirectoryEntry; pubKey: CryptoKey }>;
}

// ---------------------------------------------------------------------------
// Klucze
// ---------------------------------------------------------------------------

/** Para kluczy urządzenia klienta. Domyślnie klucz prywatny NIEeksportowalny (extractable: false). */
export async function generateDeviceKeyPair(_extractable = false): Promise<CryptoKeyPair> {
  return notImplemented("crypto.generateDeviceKeyPair");
}

/** Import pary z JWK (klucze demo z seed.ts). Klucz prywatny importowany jako extractable: false. */
export async function importJwkKeyPair(_jwk: PrivateJwk): Promise<CryptoKeyPair> {
  return notImplemented("crypto.importJwkKeyPair");
}

/** 65 B raw (0x04 || x || y). */
export async function exportRawPubKey(_key: CryptoKey): Promise<Uint8Array> {
  return notImplemented("crypto.exportRawPubKey");
}

/** Import klucza publicznego weryfikującego z 65 B raw. Rzuca przy złej długości / punkcie spoza krzywej. */
export async function importRawPubKey(_bytes: Uint8Array): Promise<CryptoKey> {
  return notImplemented("crypto.importRawPubKey");
}

/** Buduje TrustAnchors z przypiętego klucza CA (Base64url) i katalogu terminali. */
export async function buildTrustAnchors(
  _caPubkeyB64Url: string,
  _directory: readonly MerchantDirectoryEntry[],
): Promise<TrustAnchors> {
  return notImplemented("crypto.buildTrustAnchors");
}

// ---------------------------------------------------------------------------
// Hashe
// ---------------------------------------------------------------------------

export async function sha256(_bytes: Uint8Array): Promise<Uint8Array> {
  return notImplemented("crypto.sha256");
}

/** SHA256(bytes)[0..len]. */
export async function sha256Short(_bytes: Uint8Array, _len = 8): Promise<Uint8Array> {
  return notImplemented("crypto.sha256Short");
}

/** tx_hash = SHA256(receiptEnvelope.payload)[0..8]. */
export async function computeTxHash(_receiptPayloadBytes: Uint8Array): Promise<Uint8Array> {
  return notImplemented("crypto.computeTxHash");
}

/** wallet_id_short = SHA256(wallet_id)[0..8]. */
export async function computeWalletIdShort(_walletId: Uint8Array): Promise<Uint8Array> {
  return notImplemented("crypto.computeWalletIdShort");
}

/** rx_nullifier = SHA256(UTF8(prescriptionId) || salt)[0..8]. */
export async function computeRxNullifier(_prescriptionId: string, _salt: Uint8Array): Promise<Uint8Array> {
  return notImplemented("crypto.computeRxNullifier");
}

/** Losowe bajty (merchant_nonce, wallet_id, salt). */
export function randomBytes(_len: number): Uint8Array {
  return notImplemented("crypto.randomBytes");
}

// ---------------------------------------------------------------------------
// Koperty
// ---------------------------------------------------------------------------

/** Preimage podpisu: UTF8(DOMAIN_PREFIX) || byte(payloadType) || payload. */
export function buildSignaturePreimage(_payloadType: PayloadType, _payload: Uint8Array): Uint8Array {
  return notImplemented("crypto.buildSignaturePreimage");
}

/**
 * Podpisuje payload i zwraca kopertę.
 * @param signerId 0 dla CA i klienta, merchant_id dla terminala.
 * @param signerPubkey 65 B raw dla klienta; null/pusty dla CA i terminali z katalogu.
 */
export async function createSignedEnvelope(
  _payloadType: PayloadType,
  _signerId: number,
  _signerPubkey: Uint8Array | null,
  _payloadBytes: Uint8Array,
  _privateKey: CryptoKey,
): Promise<SignedEnvelope> {
  return notImplemented("crypto.createSignedEnvelope");
}

/**
 * Weryfikuje podpis PRZED dekodowaniem i zwraca surowe bajty payload.
 * Błędy: MALFORMED_FRAME (zły payload_type / brak pól), MERCHANT_UNKNOWN (signer_id spoza katalogu),
 * INVALID_SIGNATURE (zły podpis, CA z signer_id != 0, paragon bez clientPubKey).
 */
export async function verifyAndOpenEnvelope(
  _envelope: SignedEnvelope,
  _expectedType: PayloadType,
  _trust: TrustAnchors,
  _opts?: { clientPubKey?: CryptoKey },
): Promise<Result<Uint8Array>> {
  return notImplemented("crypto.verifyAndOpenEnvelope");
}
