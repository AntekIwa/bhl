import { beforeEach, describe, expect, it, vi } from "vitest";
import { CA_PUBKEY_B64URL, DEMO_MERCHANTS, type MerchantDirectoryEntry } from "@mtarcza/core";

const buildTrustAnchorsMock = vi.fn();
const loadMerchantDirectoryMock = vi.fn();
const saveMerchantDirectoryMock = vi.fn();
const loadTerminalKeyMock = vi.fn();
const saveTerminalKeyMock = vi.fn();
const fetchMerchantDirectoryMock = vi.fn();
const enrollMerchantMock = vi.fn();

vi.mock("@mtarcza/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mtarcza/core")>();
  return {
    ...actual,
    buildTrustAnchors: (...args: unknown[]) => buildTrustAnchorsMock(...args),
  };
});

vi.mock("../src/storage/db", () => ({
  loadMerchantDirectory: () => loadMerchantDirectoryMock(),
  saveMerchantDirectory: (...a: unknown[]) => saveMerchantDirectoryMock(...a),
  loadTerminalKey: (...a: unknown[]) => loadTerminalKeyMock(...a),
  saveTerminalKey: (...a: unknown[]) => saveTerminalKeyMock(...a),
}));

vi.mock("../src/lib/api", () => ({
  fetchMerchantDirectory: () => fetchMerchantDirectoryMock(),
  enrollMerchant: (...a: unknown[]) => enrollMerchantMock(...a),
}));

const KLOS = DEMO_MERCHANTS[1]!;
const entry = (m = KLOS, pubkeyB64Url = "PUB"): MerchantDirectoryEntry => ({ ...m, pubkeyB64Url });

describe("lib/trust.ts", () => {
  beforeEach(() => {
    vi.resetModules();
    for (const m of [
      buildTrustAnchorsMock,
      loadMerchantDirectoryMock,
      saveMerchantDirectoryMock,
      loadTerminalKeyMock,
      saveTerminalKeyMock,
      fetchMerchantDirectoryMock,
      enrollMerchantMock,
    ]) {
      m.mockReset();
    }
  });

  it("getTrustAnchors używa przypiętego CA_PUBKEY_B64URL i cache'uje wynik", async () => {
    const fakeTrust = { caPubKey: {}, merchants: new Map() };
    loadMerchantDirectoryMock.mockResolvedValue([entry()]);
    buildTrustAnchorsMock.mockResolvedValue(fakeTrust);

    const { getTrustAnchors } = await import("../src/lib/trust");
    const [a, b] = await Promise.all([getTrustAnchors(), getTrustAnchors()]);
    expect(a).toBe(fakeTrust);
    expect(b).toBe(fakeTrust);
    expect(loadMerchantDirectoryMock).toHaveBeenCalledTimes(1);
    expect(buildTrustAnchorsMock).toHaveBeenCalledWith(CA_PUBKEY_B64URL, [entry()]);
  });

  it("getTrustAnchors resetuje cache po błędzie i pozwala na ponowną próbę", async () => {
    loadMerchantDirectoryMock.mockRejectedValueOnce(new Error("IDB failure")).mockResolvedValueOnce([]);
    const fakeTrust = { caPubKey: {}, merchants: new Map() };
    buildTrustAnchorsMock.mockResolvedValue(fakeTrust);

    const { getTrustAnchors } = await import("../src/lib/trust");
    await expect(getTrustAnchors()).rejects.toThrow("IDB failure");
    await expect(getTrustAnchors()).resolves.toBe(fakeTrust);
    expect(loadMerchantDirectoryMock).toHaveBeenCalledTimes(2);
  });

  it("refreshMerchantDirectory zapisuje katalog z Centrali i unieważnia kotwice zaufania", async () => {
    loadMerchantDirectoryMock.mockResolvedValue([]);
    buildTrustAnchorsMock.mockResolvedValue({ caPubKey: {}, merchants: new Map() });
    fetchMerchantDirectoryMock.mockResolvedValue({ caPubkeyB64Url: "ignorowany", merchants: [entry()] });

    const { getTrustAnchors, refreshMerchantDirectory, tryRefreshMerchantDirectory } = await import("../src/lib/trust");
    await getTrustAnchors();
    expect(await refreshMerchantDirectory()).toBe(1);
    expect(saveMerchantDirectoryMock).toHaveBeenCalledWith([entry()]);
    await getTrustAnchors();
    expect(loadMerchantDirectoryMock).toHaveBeenCalledTimes(2);
    // Klucz CA nigdy nie pochodzi z sieci.
    expect(buildTrustAnchorsMock).toHaveBeenLastCalledWith(CA_PUBKEY_B64URL, []);

    fetchMerchantDirectoryMock.mockRejectedValueOnce(new Error("offline"));
    await expect(tryRefreshMerchantDirectory()).resolves.toBeUndefined();
  });

  it("getMerchantContext: bez aktywacji błąd, po aktywacji klucz z IndexedDB (cache)", async () => {
    const fakePriv = { type: "private" } as unknown as CryptoKey;
    loadTerminalKeyMock
      .mockResolvedValueOnce(undefined)
      .mockResolvedValue({ merchantId: KLOS.merchantId, privateKey: fakePriv });

    const { getMerchantContext, TerminalNotActivatedError } = await import("../src/lib/trust");
    await expect(getMerchantContext(KLOS)).rejects.toBeInstanceOf(TerminalNotActivatedError);

    const ctx1 = await getMerchantContext(KLOS);
    const ctx2 = await getMerchantContext(KLOS);
    expect(ctx1).toBe(ctx2);
    expect(ctx1).toEqual({ merchantId: KLOS.merchantId, districtId: KLOS.districtId, privateKey: fakePriv });
    expect(loadTerminalKeyMock).toHaveBeenCalledTimes(2);
  });

  it("activateTerminal: nowy nieeksportowalny klucz, rejestracja kodem, zapis i odświeżenie katalogu", async () => {
    enrollMerchantMock.mockResolvedValue({ merchant: entry(), enrolledAtSec: 123 });
    fetchMerchantDirectoryMock.mockResolvedValue({ caPubkeyB64Url: "", merchants: [entry()] });

    const { activateTerminal } = await import("../src/lib/trust");
    await activateTerminal(KLOS, "ABCD-EFGH");

    const req = enrollMerchantMock.mock.calls[0]![0] as {
      merchantId: number;
      activationCode: string;
      pubkeyB64Url: string;
    };
    expect(req).toMatchObject({ merchantId: KLOS.merchantId, activationCode: "ABCD-EFGH" });
    expect(Buffer.from(req.pubkeyB64Url, "base64url")).toHaveLength(65);

    const saved = saveTerminalKeyMock.mock.calls[0]![0] as {
      privateKey: CryptoKey;
      publicKeyRawB64Url: string;
      enrolledAtSec: number;
    };
    expect(saved).toMatchObject({
      merchantId: KLOS.merchantId,
      publicKeyRawB64Url: req.pubkeyB64Url,
      enrolledAtSec: 123,
    });
    expect(saved.privateKey.extractable).toBe(false);
    expect(saveMerchantDirectoryMock).toHaveBeenCalledWith([entry()]);
  });

  it("activateTerminal: odrzucony kod nie zapisuje klucza", async () => {
    enrollMerchantMock.mockRejectedValue(new Error("Nieprawidłowy kod"));
    const { activateTerminal } = await import("../src/lib/trust");
    await expect(activateTerminal(KLOS, "ZLY")).rejects.toThrow("Nieprawidłowy kod");
    expect(saveTerminalKeyMock).not.toHaveBeenCalled();
  });
});
