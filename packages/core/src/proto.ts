// Enkodowanie/dekodowanie Protobuf + Base64url + ramka QR.
// Etap 0: ZAMROŻONE SYGNATURY + zaślepki. Implementuje Strumień 1 (feat/core-crypto), moduł 7.
//
// Wygenerowany moduł (`npm run proto:gen`) ma pola w snake_case (--keep-case), a pola uint64
// są w runtime zwykłym `number` (Long wyłączony w scripts/proto-postprocess.mjs).

import { mtarcza } from "./generated/mtarcza.js";
import { notImplemented } from "./stub.js";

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

/** Base64url bez paddingu (RFC 4648 §5). Działa w przeglądarce i Node. */
export function toBase64Url(_bytes: Uint8Array): string {
  return notImplemented("proto.toBase64Url");
}

/** Odwrotność toBase64Url. Rzuca przy niepoprawnym wejściu. */
export function fromBase64Url(_str: string): Uint8Array {
  return notImplemented("proto.fromBase64Url");
}

/** Małe litery, bez prefiksu. */
export function toHex(_bytes: Uint8Array): string {
  return notImplemented("proto.toHex");
}

export function fromHex(_hex: string): Uint8Array {
  return notImplemented("proto.fromHex");
}

export function bytesEqual(_a: Uint8Array, _b: Uint8Array): boolean {
  return notImplemented("proto.bytesEqual");
}

// ---------------------------------------------------------------------------
// Koperty i ramka QR
// ---------------------------------------------------------------------------

export function encodeEnvelope(_envelope: SignedEnvelope): Uint8Array {
  return notImplemented("proto.encodeEnvelope");
}

/** Rzuca przy niepoprawnym Protobuf. */
export function decodeEnvelope(_bytes: Uint8Array): SignedEnvelope {
  return notImplemented("proto.decodeEnvelope");
}

/** Wygodne: Base64url(encodeEnvelope(env)). */
export function envelopeToB64Url(_envelope: SignedEnvelope): string {
  return notImplemented("proto.envelopeToB64Url");
}

export function envelopeFromB64Url(_b64url: string): SignedEnvelope {
  return notImplemented("proto.envelopeFromB64Url");
}

/** Surowy rozmiar ramki w bajtach (budżet QR_FRAME_MAX_RAW_BYTES = 650). */
export function qrFrameRawSize(_frame: QrFrame): number {
  return notImplemented("proto.qrFrameRawSize");
}

/** Tekst QR: QR_PREFIX ("MT1:") + Base64url(QrFrame.encode(frame)). */
export function encodeQrFrame(_frame: QrFrame): string {
  return notImplemented("proto.encodeQrFrame");
}

/** Odwrotność encodeQrFrame. Rzuca przy braku prefiksu `MT1:` lub błędnym Protobuf. */
export function decodeQrFrame(_raw: string): QrFrame {
  return notImplemented("proto.decodeQrFrame");
}
