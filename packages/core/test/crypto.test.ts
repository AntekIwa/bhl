import { describe, expect, it } from "vitest";
import {
  CA_PUBKEY_B64URL,
  DEMO_CA_KEY_JWK,
  ErrorCode,
  PayloadType,
  ProductCategory,
  QR_PREFIX,
  RAW_PUBKEY_BYTES,
  SIGNATURE_BYTES,
  buildSignaturePreimage,
  buildTrustAnchors,
  bytesEqual,
  computeRxNullifier,
  computeTxHash,
  computeWalletIdShort,
  createSignedEnvelope,
  decodeEnvelope,
  decodeQrFrame,
  encodeEnvelope,
  encodeQrFrame,
  exportRawPubKey,
  fromBase64Url,
  fromHex,
  generateDeviceKeyPair,
  importJwkKeyPair,
  importRawPubKey,
  pb,
  qrFrameRawSize,
  randomBytes,
  toBase64Url,
  toHex,
  verifyAndOpenEnvelope,
} from "../src/index.js";
import { TEST_MERCHANTS, TEST_MERCHANT_DIRECTORY } from "./fixtures.js";

describe("proto utilities", () => {
  it("base64url i hex roundtrip oraz bytesEqual", () => {
    const data = randomBytes(73);
    const b64 = toBase64Url(data);
    expect(b64).not.toMatch(/[+/=]/);
    expect(bytesEqual(fromBase64Url(b64), data)).toBe(true);

    const hex = toHex(data);
    expect(hex).toMatch(/^[0-9a-f]+$/);
    expect(bytesEqual(fromHex(hex), data)).toBe(true);

    const diff = new Uint8Array(data);
    diff[0] ^= 0xff;
    expect(bytesEqual(data, diff)).toBe(false);
    expect(bytesEqual(data, data.slice(0, 10))).toBe(false);
  });

  it("odrzuca niepoprawny base64url, hex i prefix QR", () => {
    expect(() => fromBase64Url("bad+base64=")).toThrow();
    expect(() => fromHex("abc")).toThrow();
    expect(() => fromHex("zzzz")).toThrow();
    expect(() => decodeQrFrame("BAD:AAAA")).toThrow();
  });

  it("encodeQrFrame / decodeQrFrame roundtrip z prefiksem MT1:", async () => {
    const merchant = TEST_MERCHANTS[0]!;
    const { privateKey } = await importJwkKeyPair(merchant.privateKeyJwk);
    const reqBytes = pb.PaymentRequest.encode({
      merchant_id: merchant.merchantId,
      merchant_nonce: randomBytes(8),
      amount_grosze: 2500,
      category: ProductCategory.CATEGORY_WATER,
      merchant_timestamp_sec: 1_796_500_000,
    }).finish();
    const env = await createSignedEnvelope(
      PayloadType.PAYLOAD_PAYMENT_REQUEST,
      merchant.merchantId,
      null,
      reqBytes,
      privateKey,
    );
    const frame = { primary: env };
    const encoded = encodeQrFrame(frame);
    expect(encoded.startsWith(QR_PREFIX)).toBe(true);
    const decoded = decodeQrFrame(encoded);
    expect(qrFrameRawSize(frame)).toBe(fromBase64Url(encoded.slice(QR_PREFIX.length)).length);
    expect(decoded.primary?.signer_id).toBe(merchant.merchantId);
    expect(bytesEqual(decoded.primary!.payload!, reqBytes)).toBe(true);
  });
});

describe("crypto ECDSA P-256 i SignedEnvelope", () => {
  it("generuje nieeksportowalny klucz prywatny i eksportuje 65 B raw pubkey", async () => {
    const kp = await generateDeviceKeyPair(false);
    expect(kp.privateKey.extractable).toBe(false);
    const raw = await exportRawPubKey(kp.publicKey);
    expect(raw.length).toBe(RAW_PUBKEY_BYTES);
    expect(raw[0]).toBe(0x04);
    const imported = await importRawPubKey(raw);
    expect(imported.type).toBe("public");

    await expect(importRawPubKey(raw.slice(0, 33))).rejects.toThrow();
    const badPrefix = new Uint8Array(raw);
    badPrefix[0] = 0x02;
    await expect(importRawPubKey(badPrefix)).rejects.toThrow();
  });

  it("hashe: computeTxHash, computeWalletIdShort i deterministyczny rx_nullifier", async () => {
    const n1 = await computeRxNullifier("RX-INS-2026-001", fromBase64Url("WhulET0C6k2m2IbzqueyJA"));
    const n2 = await computeRxNullifier("RX-INS-2026-001", fromBase64Url("WhulET0C6k2m2IbzqueyJA"));
    const n3 = await computeRxNullifier("RX-INS-2026-002", fromBase64Url("WhulET0C6k2m2IbzqueyJA"));
    expect(n1.length).toBe(8);
    expect(bytesEqual(n1, n2)).toBe(true);
    expect(bytesEqual(n1, n3)).toBe(false);

    expect((await computeTxHash(new Uint8Array([1, 2, 3]))).length).toBe(8);
    expect((await computeWalletIdShort(randomBytes(16))).length).toBe(8);
  });

  it("odrzuca tamper 1 bajtu w payload (INVALID_SIGNATURE) i separację domenową PayloadType", async () => {
    const trust = await buildTrustAnchors(CA_PUBKEY_B64URL, TEST_MERCHANT_DIRECTORY);
    const merchant = TEST_MERCHANTS[1]!;
    const { privateKey } = await importJwkKeyPair(merchant.privateKeyJwk);

    const payload = pb.PaymentRequest.encode({
      merchant_id: merchant.merchantId,
      merchant_nonce: randomBytes(8),
      amount_grosze: 4500,
      category: ProductCategory.CATEGORY_FOOD,
      merchant_timestamp_sec: 1_796_500_000,
    }).finish();

    const env = await createSignedEnvelope(
      PayloadType.PAYLOAD_PAYMENT_REQUEST,
      merchant.merchantId,
      null,
      payload,
      privateKey,
    );
    expect(env.signature?.length).toBe(SIGNATURE_BYTES);

    const okRes = await verifyAndOpenEnvelope(env, PayloadType.PAYLOAD_PAYMENT_REQUEST, trust);
    expect(okRes.ok).toBe(true);

    // Tamper 1 bajtu w payloadzie po serializacji
    const decodedEnv = decodeEnvelope(encodeEnvelope(env));
    decodedEnv.payload![0] ^= 0x01;
    const tamperedRes = await verifyAndOpenEnvelope(decodedEnv, PayloadType.PAYLOAD_PAYMENT_REQUEST, trust);
    expect(tamperedRes).toEqual(expect.objectContaining({ ok: false, error: ErrorCode.INVALID_SIGNATURE }));

    // Zły expectedType -> MALFORMED_FRAME
    const wrongTypeRes = await verifyAndOpenEnvelope(env, PayloadType.PAYLOAD_GOSSIP_BATCH, trust);
    expect(wrongTypeRes).toEqual(expect.objectContaining({ ok: false, error: ErrorCode.MALFORMED_FRAME }));

    // Podmiana payload_type w kopercie pod inny oczekiwany typ -> INVALID_SIGNATURE (separacja domenowa!)
    const crossProtocolEnv = { ...env, payload_type: PayloadType.PAYLOAD_GOSSIP_BATCH };
    const crossRes = await verifyAndOpenEnvelope(crossProtocolEnv, PayloadType.PAYLOAD_GOSSIP_BATCH, trust);
    expect(crossRes).toEqual(expect.objectContaining({ ok: false, error: ErrorCode.INVALID_SIGNATURE }));

    expect(buildSignaturePreimage(PayloadType.PAYLOAD_PAYMENT_REQUEST, new Uint8Array([1])).length).toBe(
      "MTARCZA_V1:".length + 2,
    );
  });

  it("blokuje podszycie się pod CA i nieznanego merchanta", async () => {
    const trust = await buildTrustAnchors(CA_PUBKEY_B64URL, TEST_MERCHANT_DIRECTORY);
    const attacker = await generateDeviceKeyPair(false);
    const caKeys = await importJwkKeyPair(DEMO_CA_KEY_JWK);

    const certPayload = pb.WalletCertificate.encode({
      wallet_id: randomBytes(16),
      client_pubkey: await exportRawPubKey(attacker.publicKey),
      max_total_grosze: 30_000,
      max_tx_grosze: 8_000,
      valid_until_sec: 2_000_000_000,
      tier: 1,
    }).finish();

    // Atakujący podpisuje własnym kluczem jako signer_id=0 (CA)
    const fakeCaCert = await createSignedEnvelope(
      PayloadType.PAYLOAD_WALLET_CERT,
      0,
      null,
      certPayload,
      attacker.privateKey,
    );
    expect(await verifyAndOpenEnvelope(fakeCaCert, PayloadType.PAYLOAD_WALLET_CERT, trust)).toEqual(
      expect.objectContaining({ ok: false, error: ErrorCode.INVALID_SIGNATURE }),
    );

    // Prawdziwy podpis CA, ale z signer_id != 0 -> odrzucone
    const badSignerIdCert = await createSignedEnvelope(
      PayloadType.PAYLOAD_WALLET_CERT,
      1,
      null,
      certPayload,
      caKeys.privateKey,
    );
    expect(await verifyAndOpenEnvelope(badSignerIdCert, PayloadType.PAYLOAD_WALLET_CERT, trust)).toEqual(
      expect.objectContaining({ ok: false, error: ErrorCode.INVALID_SIGNATURE }),
    );

    // Nieznany merchant signer_id=999 -> MERCHANT_UNKNOWN
    const unknownMerchantEnv = await createSignedEnvelope(
      PayloadType.PAYLOAD_PAYMENT_REQUEST,
      999,
      null,
      new Uint8Array([1, 2, 3]),
      attacker.privateKey,
    );
    expect(await verifyAndOpenEnvelope(unknownMerchantEnv, PayloadType.PAYLOAD_PAYMENT_REQUEST, trust)).toEqual(
      expect.objectContaining({ ok: false, error: ErrorCode.MERCHANT_UNKNOWN }),
    );

    // Paragon bez przekazanego clientPubKey -> INVALID_SIGNATURE
    const receiptEnv = await createSignedEnvelope(
      PayloadType.PAYLOAD_PAYMENT_RECEIPT,
      0,
      await exportRawPubKey(attacker.publicKey),
      new Uint8Array([1, 2, 3]),
      attacker.privateKey,
    );
    expect(await verifyAndOpenEnvelope(receiptEnv, PayloadType.PAYLOAD_PAYMENT_RECEIPT, trust)).toEqual(
      expect.objectContaining({ ok: false, error: ErrorCode.INVALID_SIGNATURE }),
    );
  });
});
