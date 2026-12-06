import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorCode } from "@mtarcza/core";
import { ApiError, issueCertificate, postSync, revokeCertificate } from "../src/lib/api";

describe("api.ts", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("issueCertificate wysyła POST JSON na /api/certificates/issue i zwraca odpowiedź", async () => {
    const mockPayload = {
      walletId: "abcd",
      walletCertEnvelopeB64Url: "env",
      validUntilSec: 1_800_000_000,
      prescriptionsB64Url: [],
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(mockPayload), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await issueCertificate({ peselHash: "hash1", clientPubkeyB64Url: "pub1", tier: 1 });
    expect(res).toEqual(mockPayload);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/certificates/issue",
      expect.objectContaining({
        method: "POST",
        headers: { "content-type": "application/json" },
      }),
    );
  });

  it("revokeCertificate wysyła POST JSON na /api/certificates/revoke", async () => {
    const mockPayload = { revoked: true, revokedAtSec: 1_796_500_100 };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(mockPayload), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await revokeCertificate({ peselHash: "hash1", walletId: "w1" });
    expect(res).toEqual(mockPayload);
    expect(fetchMock).toHaveBeenCalledWith("/api/certificates/revoke", expect.objectContaining({ method: "POST" }));
  });

  it("postSync wysyła binarne application/octet-stream na /api/sync", async () => {
    const mockSync = {
      acceptedReceipts: 2,
      duplicateIgnored: 0,
      invalidRejected: 0,
      newForksDetected: 0,
      newRxClonesDetected: 0,
    };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(mockSync), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const body = new Uint8Array([1, 2, 3, 4]);
    const res = await postSync(body);
    expect(res).toEqual(mockSync);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/sync");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "content-type": "application/octet-stream" });
    expect(init.body).toBeInstanceOf(Uint8Array);
  });

  it("rzuca ApiError ze statusem 0 przy błędzie sieci (tryb offline)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(issueCertificate({ peselHash: "h", clientPubkeyB64Url: "p" })).rejects.toMatchObject({
      name: "ApiError",
      status: 0,
      code: undefined,
    });
  });

  it("mapuje HTTP 409 bez pola code na ACTIVE_LEASE_CONFLICT oraz parsuje code z JSON-a", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("Conflict", { status: 409 })));
    await expect(issueCertificate({ peselHash: "h", clientPubkeyB64Url: "p" })).rejects.toMatchObject({
      status: 409,
      code: ErrorCode.ACTIVE_LEASE_CONFLICT,
    });

    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ code: ErrorCode.FORK_DETECTED, message: "Zły podpis" }), { status: 400 }),
        ),
    );
    await expect(postSync(new Uint8Array([1]))).rejects.toEqual(
      expect.objectContaining({
        status: 400,
        code: ErrorCode.FORK_DETECTED,
        message: "Zły podpis",
      }),
    );

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: ErrorCode.INVALID_SIGNATURE }), { status: 403 })),
    );
    const err = await postSync(new Uint8Array([1])).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe(ErrorCode.INVALID_SIGNATURE);
  });
});
