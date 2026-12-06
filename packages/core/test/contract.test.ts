// Test kontraktu Etapu 0: spójność seed.ts i wygenerowanego Protobuf.
// Używa wyłącznie surowego Web Crypto (nie zaślepek z crypto.ts), więc działa przed Strumieniem 1.
import { describe, expect, it } from "vitest";
import {
  CA_PUBKEY_B64URL,
  DEMO_CA_KEY_JWK,
  DEMO_CITIZENS,
  DEMO_DISTRICTS,
  DEMO_MERCHANTS,
  ErrorCode,
  ProductCategory,
  pb,
} from "../src/index.js";
import { TEST_MERCHANTS, TEST_MERCHANT_DIRECTORY } from "./fixtures.js";
import type { DemoKeyJwk } from "../src/seed.js";

const subtle = globalThis.crypto.subtle;
const ALG = { name: "ECDSA", namedCurve: "P-256" } as const;

async function rawPubFromJwk(jwk: DemoKeyJwk): Promise<Uint8Array<ArrayBuffer>> {
  const { d: _d, ...pub } = jwk;
  const key = await subtle.importKey("jwk", pub, ALG, true, ["verify"]);
  return new Uint8Array(await subtle.exportKey("raw", key));
}

async function signVerifyRoundtrip(jwk: DemoKeyJwk, rawPub: Uint8Array<ArrayBuffer>): Promise<boolean> {
  const priv = await subtle.importKey("jwk", jwk, ALG, false, ["sign"]);
  const pub = await subtle.importKey("raw", rawPub, ALG, false, ["verify"]);
  const msg = new TextEncoder().encode("MTARCZA_V1:contract");
  const sig = new Uint8Array(await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, priv, msg));
  expect(sig.length).toBe(64); // IEEE P1363 r || s
  return subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, sig, msg);
}

const b64u = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");

describe("seed.ts", () => {
  it("CA: przypięty klucz publiczny odpowiada kluczowi prywatnemu", async () => {
    const raw = await rawPubFromJwk(DEMO_CA_KEY_JWK);
    expect(raw.length).toBe(65);
    expect(raw[0]).toBe(0x04);
    expect(b64u(raw)).toBe(CA_PUBKEY_B64URL);
    expect(await signVerifyRoundtrip(DEMO_CA_KEY_JWK, raw)).toBe(true);
  });

  it("18 punktów w 6 dzielnicach; seed nie zawiera kluczy terminali", () => {
    expect(DEMO_MERCHANTS.map((m) => m.merchantId)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
    expect(new Set(DEMO_MERCHANTS.map((m) => m.districtId))).toEqual(new Set([1, 2, 3, 4, 5, 6]));
    for (const m of DEMO_MERCHANTS) {
      expect(DEMO_DISTRICTS.find((d) => d.districtId === m.districtId)?.name).toBe(m.districtName);
    }
    for (const m of DEMO_MERCHANTS) {
      expect(m).not.toHaveProperty("privateKeyJwk");
      expect(m).not.toHaveProperty("pubkeyB64Url");
    }
    // Fixture'y testowe opisują te same punkty.
    expect(TEST_MERCHANTS.map(({ privateKeyJwk: _k, pubkeyB64Url: _p, ...meta }) => meta)).toEqual(DEMO_MERCHANTS);
  });

  it("fixture'y testowe: klucze katalogu pasują do kluczy prywatnych", async () => {
    for (const m of TEST_MERCHANTS) {
      const raw = await rawPubFromJwk(m.privateKeyJwk);
      expect(b64u(raw), m.name).toBe(m.pubkeyB64Url);
      expect(await signVerifyRoundtrip(m.privateKeyJwk, raw), m.name).toBe(true);
    }
  });

  it("katalog publiczny nie zawiera kluczy prywatnych", () => {
    for (const entry of TEST_MERCHANT_DIRECTORY) {
      expect(entry).not.toHaveProperty("privateKeyJwk");
    }
  });

  it("profile obywateli: senior ma darmową e-Receptę z 16 B solą", () => {
    expect(DEMO_CITIZENS.map((c) => c.profileId).slice(0, 3)).toEqual(["senior", "honest", "fraud"]);
    expect(DEMO_CITIZENS.map((c) => c.profileId).slice(3)).toEqual([
      "client1",
      "client2",
      "client3",
      "client4",
      "client5",
      "fraud1",
      "fraud2",
    ]);
    expect(DEMO_CITIZENS.filter((c) => c.prescriptions.length > 0).map((c) => c.profileId)).toEqual([
      "senior",
      "client1",
      "client2",
    ]);
    const rxIds = DEMO_CITIZENS.flatMap((c) => c.prescriptions.map((rx) => rx.prescriptionId));
    expect(new Set(rxIds).size).toBe(rxIds.length);
    expect(new Set(DEMO_CITIZENS.map((c) => c.peselHash)).size).toBe(DEMO_CITIZENS.length);
    const rx = DEMO_CITIZENS[0]!.prescriptions[0]!;
    expect(rx.prescriptionId).toBe("RX-INS-2026-001");
    expect(rx.priceGrosze).toBe(0);
    expect(Buffer.from(rx.saltB64Url, "base64url").length).toBe(16);
  });
});

describe("wygenerowany Protobuf", () => {
  it("roundtrip PaymentRequest; uint64 jest zwykłym number", () => {
    const bytes = pb.PaymentRequest.encode({
      merchant_id: 2,
      merchant_nonce: new Uint8Array(8).fill(7),
      amount_grosze: 4500,
      category: ProductCategory.CATEGORY_FOOD,
      merchant_timestamp_sec: 1_796_500_000,
    }).finish();
    const decoded = pb.PaymentRequest.decode(bytes);
    expect(decoded.amount_grosze).toBe(4500);
    expect(decoded.category).toBe(ProductCategory.CATEGORY_FOOD);
    expect(typeof decoded.merchant_timestamp_sec).toBe("number");
    expect(decoded.merchant_timestamp_sec).toBe(1_796_500_000);
  });

  it("ErrorCode jest stringowym enumem (zgodny z JSON API)", () => {
    expect(ErrorCode.FORK_DETECTED).toBe("FORK_DETECTED");
  });
});
