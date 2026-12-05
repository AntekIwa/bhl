import { beforeEach, describe, expect, it, vi } from "vitest";
import { CA_PUBKEY_B64URL, DEMO_MERCHANTS, DEMO_MERCHANT_DIRECTORY } from "@mtarcza/core";

const buildTrustAnchorsMock = vi.fn();
const importJwkKeyPairMock = vi.fn();
const loadMerchantDirectoryMock = vi.fn();

vi.mock("@mtarcza/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mtarcza/core")>();
  return {
    ...actual,
    buildTrustAnchors: (...args: unknown[]) => buildTrustAnchorsMock(...args),
    importJwkKeyPair: (...args: unknown[]) => importJwkKeyPairMock(...args),
  };
});

vi.mock("../src/storage/db", () => ({
  loadMerchantDirectory: () => loadMerchantDirectoryMock(),
}));

describe("lib/trust.ts", () => {
  beforeEach(() => {
    vi.resetModules();
    buildTrustAnchorsMock.mockReset();
    importJwkKeyPairMock.mockReset();
    loadMerchantDirectoryMock.mockReset();
  });

  it("getTrustAnchors używa przypiętego CA_PUBKEY_B64URL i cache'uje wynik", async () => {
    const fakeTrust = { caPubKey: {}, merchants: new Map() };
    loadMerchantDirectoryMock.mockResolvedValue(DEMO_MERCHANT_DIRECTORY);
    buildTrustAnchorsMock.mockResolvedValue(fakeTrust);

    const { getTrustAnchors } = await import("../src/lib/trust");
    const [a, b] = await Promise.all([getTrustAnchors(), getTrustAnchors()]);
    expect(a).toBe(fakeTrust);
    expect(b).toBe(fakeTrust);
    expect(loadMerchantDirectoryMock).toHaveBeenCalledTimes(1);
    expect(buildTrustAnchorsMock).toHaveBeenCalledWith(CA_PUBKEY_B64URL, DEMO_MERCHANT_DIRECTORY);
  });

  it("getTrustAnchors resetuje cache po błędzie i pozwala na ponowną próbę", async () => {
    loadMerchantDirectoryMock.mockRejectedValueOnce(new Error("IDB failure")).mockResolvedValueOnce(DEMO_MERCHANT_DIRECTORY);
    const fakeTrust = { caPubKey: {}, merchants: new Map() };
    buildTrustAnchorsMock.mockResolvedValue(fakeTrust);

    const { getTrustAnchors } = await import("../src/lib/trust");
    await expect(getTrustAnchors()).rejects.toThrow("IDB failure");
    await expect(getTrustAnchors()).resolves.toBe(fakeTrust);
    expect(loadMerchantDirectoryMock).toHaveBeenCalledTimes(2);
  });

  it("getMerchantContext buduje kontekst terminala, cache'uje go i czyści cache po błędzie", async () => {
    const merchant = DEMO_MERCHANTS[0]!;
    const fakePriv = { type: "private" } as unknown as CryptoKey;
    importJwkKeyPairMock
      .mockRejectedValueOnce(new Error("WebCrypto unavailable"))
      .mockResolvedValueOnce({ privateKey: fakePriv, publicKey: {} });

    const { getMerchantContext } = await import("../src/lib/trust");
    await expect(getMerchantContext(merchant)).rejects.toThrow("WebCrypto unavailable");

    const ctx1 = await getMerchantContext(merchant);
    const ctx2 = await getMerchantContext(merchant);
    expect(ctx1).toBe(ctx2);
    expect(ctx1).toEqual({
      merchantId: merchant.merchantId,
      districtId: merchant.districtId,
      privateKey: fakePriv,
    });
    expect(importJwkKeyPairMock).toHaveBeenCalledTimes(2);
  });
});
