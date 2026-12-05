// Enkodowanie/dekodowanie Protobuf + Base64url + ramka QR.
// Strumień 1 (stage1), moduł 7.
//
// Wygenerowany moduł (`npm run proto:gen`) ma pola w snake_case (--keep-case), a pola uint64
// są w runtime zwykłym `number` (Long wyłączony w scripts/proto-postprocess.mjs).

import { QR_PREFIX } from "./constants.js";
import { mtarcza } from "./generated/mtarcza.js";

/** Namespace wygenerowanych klas wiadomości: `pb.PaymentRequest.encode(...)`, `pb.QrFrame.decode(...)`. */
export const pb = mtarcza.v1;

// Enumy (wartość + typ pod tą samą nazwą).
export const ProductCategory = mtarcza.v1.ProductCategory;
export type ProductCategory = mtarcza.v1.ProductCategory;
export const PayloadType = mtarcza.v1.PayloadType;
export type PayloadType = mtarcza.v1.PayloadType;

// Kształty wiadomości (interfejsy generowane przez pbts; pola opcjonalne / nullable).
export type SignedEnvelope = mtarcza.v1.ISignedEnvelope;
export type WalletCertificate = mtarcza.v1.IWalletCertificate;
export type PrescriptionCertificate = mtarcza.v1.IPrescriptionCertificate;
export type WalletStateRecord = mtarcza.v1.IWalletStateRecord;
export type RxNullifierRecord = mtarcza.v1.IRxNullifierRecord;
export type GossipBatch = mtarcza.v1.IGossipBatch;
export type PaymentRequest = mtarcza.v1.IPaymentRequest;
export type PaymentReceipt = mtarcza.v1.IPaymentReceipt;
export type QrFrame = mtarcza.v1.IQrFrame;
export type DistrictFlowEdge = mtarcza.v1.IDistrictFlowEdge;
export type SyncUpload = mtarcza.v1.ISyncUpload;

// ---------------------------------------------------------------------------
// Base64url / hex
// ---------------------------------------------------------------------------

const BASE64URL_RE = /^[A-Za-z0-9_-]*$/;
const HEX_RE = /^[0-9a-fA-F]*$/;

/** Base64url bez paddingu (RFC 4648 §5). Działa w przeglądarce i Node. */
export function toBase64Url(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Odwrotność toBase64Url. Rzuca przy niepoprawnym wejściu. */
export function fromBase64Url(str: string): Uint8Array {
  if (!BASE64URL_RE.test(str) || str.length % 4 === 1) {
    throw new Error("Invalid base64url string");
  }
  const base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (base64.length % 4)) % 4;
  const padded = base64 + "=".repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** Małe litery, bez prefiksu. */
export function toHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

export function fromHex(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !HEX_RE.test(hex)) {
    throw new Error("Invalid hex string");
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

// ---------------------------------------------------------------------------
// Koperty i ramka QR
// ---------------------------------------------------------------------------

export function encodeEnvelope(envelope: SignedEnvelope): Uint8Array {
  return pb.SignedEnvelope.encode(envelope).finish();
}

/** Rzuca przy niepoprawnym Protobuf. */
export function decodeEnvelope(bytes: Uint8Array): SignedEnvelope {
  return pb.SignedEnvelope.decode(bytes);
}

/** Wygodne: Base64url(encodeEnvelope(env)). */
export function envelopeToB64Url(envelope: SignedEnvelope): string {
  return toBase64Url(encodeEnvelope(envelope));
}

export function envelopeFromB64Url(b64url: string): SignedEnvelope {
  return decodeEnvelope(fromBase64Url(b64url));
}

/** Surowy rozmiar ramki w bajtach (budżet QR_FRAME_MAX_RAW_BYTES = 650). */
export function qrFrameRawSize(frame: QrFrame): number {
  return pb.QrFrame.encode(frame).finish().length;
}

/** Tekst QR: QR_PREFIX ("MT1:") + Base64url(QrFrame.encode(frame)). */
export function encodeQrFrame(frame: QrFrame): string {
  const bytes = pb.QrFrame.encode(frame).finish();
  return `${QR_PREFIX}${toBase64Url(bytes)}`;
}

/** Odwrotność encodeQrFrame. Rzuca przy braku prefiksu `MT1:` lub błędnym Protobuf. */
export function decodeQrFrame(raw: string): QrFrame {
  if (!raw.startsWith(QR_PREFIX)) {
    throw new Error(`Invalid QR frame prefix: expected "${QR_PREFIX}"`);
  }
  const encoded = raw.slice(QR_PREFIX.length);
  const bytes = fromBase64Url(encoded);
  return pb.QrFrame.decode(bytes);
}
