// Natywna kryptografia Web Crypto (ECDSA P-256 + SHA-256, klucze 65 B "raw", podpisy 64 B P1363).
// Strumień 1 (stage1), moduł 8.
//
// Używa wyłącznie globalThis.crypto.subtle — identycznie w Chrome/Safari i Node >= 24.
//
// Uwaga TS 5.9: `Uint8Array` (= Uint8Array<ArrayBufferLike>) nie jest przypisywalny do `BufferSource`
// w subtle.sign/verify/digest/importKey. Bajty z protobufjs (subarray bufora) należy skopiować:
// `new Uint8Array(bytes)` daje Uint8Array<ArrayBuffer> — przy okazji odcina offset współdzielonego bufora.

import {
  CA_SIGNER_ID,
  DOMAIN_PREFIX,
  RAW_PUBKEY_BYTES,
  SHORT_HASH_BYTES,
  SIGNATURE_BYTES,
} from "./constants.js";
import { PayloadType, fromBase64Url } from "./proto.js";
import type { SignedEnvelope } from "./proto.js";
import { ErrorCode } from "./types.js";
import type { MerchantDirectoryEntry, Result } from "./types.js";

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

const subtle = globalThis.crypto.subtle;
const ECDSA_KEY_ALG = { name: "ECDSA", namedCurve: "P-256" } as const;
const ECDSA_SIGN_ALG = { name: "ECDSA", hash: "SHA-256" } as const;
const textEncoder = new TextEncoder();
const DOMAIN_PREFIX_BYTES = textEncoder.encode(DOMAIN_PREFIX);

function toBufferBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return new Uint8Array(bytes);
}

// ---------------------------------------------------------------------------
// Klucze
// ---------------------------------------------------------------------------

/** Para kluczy urządzenia klienta. Domyślnie klucz prywatny NIEeksportowalny (extractable: false). */
export async function generateDeviceKeyPair(extractable = false): Promise<CryptoKeyPair> {
  return subtle.generateKey(ECDSA_KEY_ALG, extractable, ["sign", "verify"]);
}

/** Import pary z JWK (klucze demo z seed.ts). Klucz prywatny importowany jako extractable: false. */
export async function importJwkKeyPair(jwk: PrivateJwk): Promise<CryptoKeyPair> {
  const pubJwk: JsonWebKey = { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y };
  const privJwk: JsonWebKey = { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d };
  const [publicKey, privateKey] = await Promise.all([
    subtle.importKey("jwk", pubJwk, ECDSA_KEY_ALG, true, ["verify"]),
    subtle.importKey("jwk", privJwk, ECDSA_KEY_ALG, false, ["sign"]),
  ]);
  return { publicKey, privateKey };
}

/** 65 B raw (0x04 || x || y). */
export async function exportRawPubKey(key: CryptoKey): Promise<Uint8Array> {
  const raw = await subtle.exportKey("raw", key);
  return new Uint8Array(raw);
}

/** Import klucza publicznego weryfikującego z 65 B raw. Rzuca przy złej długości / punkcie spoza krzywej. */
export async function importRawPubKey(bytes: Uint8Array): Promise<CryptoKey> {
  if (bytes.length !== RAW_PUBKEY_BYTES || bytes[0] !== 0x04) {
    throw new Error(`Invalid raw P-256 public key (expected ${RAW_PUBKEY_BYTES} bytes starting with 0x04)`);
  }
  return subtle.importKey("raw", toBufferBytes(bytes), ECDSA_KEY_ALG, true, ["verify"]);
}

/** Buduje TrustAnchors z przypiętego klucza CA (Base64url) i katalogu terminali. */
export async function buildTrustAnchors(
  caPubkeyB64Url: string,
  directory: readonly MerchantDirectoryEntry[],
): Promise<TrustAnchors> {
  const caPubKey = await importRawPubKey(fromBase64Url(caPubkeyB64Url));
  const merchants = new Map<number, { entry: MerchantDirectoryEntry; pubKey: CryptoKey }>();
  await Promise.all(
    directory.map(async (entry) => {
      const pubKey = await importRawPubKey(fromBase64Url(entry.pubkeyB64Url));
      merchants.set(entry.merchantId, { entry, pubKey });
    }),
  );
  return { caPubKey, merchants };
}

// ---------------------------------------------------------------------------
// Hashe
// ---------------------------------------------------------------------------

export async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  const digest = await subtle.digest("SHA-256", toBufferBytes(bytes));
  return new Uint8Array(digest);
}

/** SHA256(bytes)[0..len]. */
export async function sha256Short(bytes: Uint8Array, len = SHORT_HASH_BYTES): Promise<Uint8Array> {
  const full = await sha256(bytes);
  return full.slice(0, len);
}

/** tx_hash = SHA256(receiptEnvelope.payload)[0..8]. */
export async function computeTxHash(receiptPayloadBytes: Uint8Array): Promise<Uint8Array> {
  return sha256Short(receiptPayloadBytes, SHORT_HASH_BYTES);
}

/** wallet_id_short = SHA256(wallet_id)[0..8]. */
export async function computeWalletIdShort(walletId: Uint8Array): Promise<Uint8Array> {
  return sha256Short(walletId, SHORT_HASH_BYTES);
}

/** rx_nullifier = SHA256(UTF8(prescriptionId) || salt)[0..8]. */
export async function computeRxNullifier(prescriptionId: string, salt: Uint8Array): Promise<Uint8Array> {
  const idBytes = textEncoder.encode(prescriptionId);
  const combined = new Uint8Array(idBytes.length + salt.length);
  combined.set(idBytes, 0);
  combined.set(salt, idBytes.length);
  return sha256Short(combined, SHORT_HASH_BYTES);
}

/** Losowe bajty (merchant_nonce, wallet_id, salt). */
export function randomBytes(len: number): Uint8Array {
  const out = new Uint8Array(len);
  globalThis.crypto.getRandomValues(out);
  return out;
}

// ---------------------------------------------------------------------------
// Koperty
// ---------------------------------------------------------------------------

/** Preimage podpisu: UTF8(DOMAIN_PREFIX) || byte(payloadType) || payload. */
export function buildSignaturePreimage(payloadType: PayloadType, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(DOMAIN_PREFIX_BYTES.length + 1 + payload.length);
  out.set(DOMAIN_PREFIX_BYTES, 0);
  out[DOMAIN_PREFIX_BYTES.length] = payloadType & 0xff;
  out.set(payload, DOMAIN_PREFIX_BYTES.length + 1);
  return out;
}

/**
 * Podpisuje payload i zwraca kopertę.
 * @param signerId 0 dla CA i klienta, merchant_id dla terminala.
 * @param signerPubkey 65 B raw dla klienta; null/pusty dla CA i terminali z katalogu.
 */
export async function createSignedEnvelope(
  payloadType: PayloadType,
  signerId: number,
  signerPubkey: Uint8Array | null,
  payloadBytes: Uint8Array,
  privateKey: CryptoKey,
): Promise<SignedEnvelope> {
  const preimage = buildSignaturePreimage(payloadType, payloadBytes);
  const signature = new Uint8Array(await subtle.sign(ECDSA_SIGN_ALG, privateKey, toBufferBytes(preimage)));
  return {
    payload_type: payloadType,
    signer_id: signerId,
    signer_pubkey: signerPubkey ? new Uint8Array(signerPubkey) : new Uint8Array(0),
    payload: new Uint8Array(payloadBytes),
    signature,
  };
}

/**
 * Weryfikuje podpis PRZED dekodowaniem i zwraca surowe bajty payload.
 * Błędy: MALFORMED_FRAME (zły payload_type / brak pól), MERCHANT_UNKNOWN (signer_id spoza katalogu),
 * INVALID_SIGNATURE (zły podpis, CA z signer_id != 0, paragon bez clientPubKey).
 */
export async function verifyAndOpenEnvelope(
  envelope: SignedEnvelope,
  expectedType: PayloadType,
  trust: TrustAnchors,
  opts?: { clientPubKey?: CryptoKey },
): Promise<Result<Uint8Array>> {
  if (!envelope || envelope.payload_type !== expectedType) {
    return {
      ok: false,
      error: ErrorCode.MALFORMED_FRAME,
      detail: `Unexpected payload_type: ${envelope?.payload_type} (expected ${expectedType})`,
    };
  }
  if (!envelope.payload || envelope.payload.length === 0 || !envelope.signature || envelope.signature.length === 0) {
    return {
      ok: false,
      error: ErrorCode.MALFORMED_FRAME,
      detail: "Envelope missing payload or signature",
    };
  }

  const signerId = envelope.signer_id ?? 0;
  let verifyKey: CryptoKey;

  switch (expectedType) {
    case PayloadType.PAYLOAD_WALLET_CERT:
    case PayloadType.PAYLOAD_RX_CERT: {
      if (signerId !== CA_SIGNER_ID) {
        return {
          ok: false,
          error: ErrorCode.INVALID_SIGNATURE,
          detail: `CA envelope must have signer_id=${CA_SIGNER_ID}, got ${signerId}`,
        };
      }
      verifyKey = trust.caPubKey;
      break;
    }
    case PayloadType.PAYLOAD_GOSSIP_BATCH:
    case PayloadType.PAYLOAD_PAYMENT_REQUEST:
    case PayloadType.PAYLOAD_SYNC_UPLOAD: {
      const merchant = trust.merchants.get(signerId);
      if (!merchant) {
        return {
          ok: false,
          error: ErrorCode.MERCHANT_UNKNOWN,
          detail: `Unknown merchant signer_id=${signerId}`,
        };
      }
      verifyKey = merchant.pubKey;
      break;
    }
    case PayloadType.PAYLOAD_PAYMENT_RECEIPT: {
      if (signerId !== 0) {
        return {
          ok: false,
          error: ErrorCode.INVALID_SIGNATURE,
          detail: `Client receipt must have signer_id=0, got ${signerId}`,
        };
      }
      if (!opts?.clientPubKey) {
        return {
          ok: false,
          error: ErrorCode.INVALID_SIGNATURE,
          detail: "Missing clientPubKey for receipt verification",
        };
      }
      verifyKey = opts.clientPubKey;
      break;
    }
    default: {
      return {
        ok: false,
        error: ErrorCode.MALFORMED_FRAME,
        detail: `Unsupported payload type ${expectedType}`,
      };
    }
  }

  if (envelope.signature.length !== SIGNATURE_BYTES) {
    return {
      ok: false,
      error: ErrorCode.INVALID_SIGNATURE,
      detail: `Invalid signature length ${envelope.signature.length}`,
    };
  }

  const preimage = buildSignaturePreimage(expectedType, envelope.payload);
  let valid = false;
  try {
    valid = await subtle.verify(
      ECDSA_SIGN_ALG,
      verifyKey,
      toBufferBytes(envelope.signature),
      toBufferBytes(preimage),
    );
  } catch {
    valid = false;
  }

  if (!valid) {
    return {
      ok: false,
      error: ErrorCode.INVALID_SIGNATURE,
      detail: "ECDSA signature verification failed",
    };
  }

  return { ok: true, value: new Uint8Array(envelope.payload) };
}
