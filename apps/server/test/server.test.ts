// Testy integracyjne Centrali (moduł 18): fastify.inject + baza :memory: + pełne przepływy offline z @mtarcza/core.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  CA_PUBKEY_B64URL,
  DEMO_CITIZENS,
  DEMO_MERCHANTS,
  ErrorCode,
  PayloadType,
  ProductCategory,
  buildSyncUpload,
  buildTrustAnchors,
  clientParseRequest,
  clientProcessRequestAndSign,
  createClientWalletState,
  createSignedEnvelope,
  createTerminalState,
  envelopeFromB64Url,
  envelopeToB64Url,
  exportRawPubKey,
  flowCountsToEdges,
  generateDeviceKeyPair,
  merchantCreateRequest,
  merchantVerifyAndCommit,
  pb,
  randomBytes,
  toBase64Url,
  type ClientContext,
  type ClientWalletState,
  type CommitResult,
  type DemoProfileId,
  type ActivationCodeResponse,
  type AdminMerchantsResponse,
  type BatchActivationCodesResponse,
  type DemoResetResponse,
  type EnrollMerchantResponse,
  type IssueCertResponse,
  type MerchantContext,
  type MerchantDirectoryResponse,
  type SyncResponse,
  type TelemetryDashboardResponse,
  type TerminalState,
  type TrustAnchors,
} from "@mtarcza/core";
import { buildApp } from "../src/app.js";

const T0 = 1_796_500_000;
const STAFF_TOKEN = "test-staff-token";
const STAFF_AUTH = { authorization: `Bearer ${STAFF_TOKEN}` };
let clock = T0;
let app: FastifyInstance;
let trust: TrustAnchors;

beforeEach(async () => {
  clock = T0;
  ({ app } = await buildApp({ dbPath: ":memory:", now: () => clock, staffToken: STAFF_TOKEN }));
  enrolled.clear();
  await refreshTrust();
});

/** Klucze terminali aktywowanych w bieżącym teście (merchantId -> kontekst podpisu). */
const enrolled = new Map<number, MerchantContext>();

/** Jak telefon: kotwice zaufania z katalogu Centrali (tylko aktywowane terminale). */
async function refreshTrust(): Promise<void> {
  const res = await app.inject({ method: "GET", url: "/api/merchants/directory" });
  trust = await buildTrustAnchors(CA_PUBKEY_B64URL, res.json<MerchantDirectoryResponse>().merchants);
}

async function issueActivationCode(merchantId: number): Promise<string> {
  const res = await app.inject({
    method: "POST",
    url: `/api/admin/merchants/${merchantId}/activation-code`,
    headers: STAFF_AUTH,
  });
  expect(res.statusCode, res.body).toBe(200);
  return res.json<ActivationCodeResponse>().activationCode;
}

async function enroll(merchantId: number, activationCode: string, pubkeyB64Url: string) {
  return app.inject({
    method: "POST",
    url: "/api/merchants/enroll",
    payload: { merchantId, activationCode, pubkeyB64Url },
  });
}

/** Aktywacja terminala jak na telefonie: para kluczy na urządzeniu + kod ze sztabu. */
async function activateTerminal(merchantId: number): Promise<MerchantContext> {
  const keys = await generateDeviceKeyPair();
  const pub = toBase64Url(await exportRawPubKey(keys.publicKey));
  const res = await enroll(merchantId, await issueActivationCode(merchantId), pub);
  expect(res.statusCode, res.body).toBe(200);
  const m = DEMO_MERCHANTS.find((x) => x.merchantId === merchantId)!;
  const ctx = { merchantId, districtId: m.districtId, privateKey: keys.privateKey };
  enrolled.set(merchantId, ctx);
  await refreshTrust();
  return ctx;
}

afterEach(async () => {
  await app.close();
});

const citizen = (p: DemoProfileId) => DEMO_CITIZENS.find((c) => c.profileId === p)!;

// ---------------------------------------------------------------------------
// Symulacja urządzeń (klient i terminale offline)
// ---------------------------------------------------------------------------

interface Device {
  profileId: DemoProfileId;
  client: ClientContext;
}

async function newDevice(profileId: DemoProfileId): Promise<Device> {
  const kp = await generateDeviceKeyPair(false);
  return { profileId, client: { privateKey: kp.privateKey, publicKeyRaw: await exportRawPubKey(kp.publicKey) } };
}

async function issueRaw(device: Device) {
  return app.inject({
    method: "POST",
    url: "/api/certificates/issue",
    payload: {
      peselHash: citizen(device.profileId).peselHash,
      clientPubkeyB64Url: toBase64Url(device.client.publicKeyRaw),
    },
  });
}

async function issueWallet(device: Device): Promise<ClientWalletState> {
  const res = await issueRaw(device);
  expect(res.statusCode).toBe(200);
  const issued = res.json<IssueCertResponse>();
  const wallet = await createClientWalletState(device.profileId, issued, device.client, trust);
  if (!wallet.ok) throw new Error(`createClientWalletState: ${wallet.error}`);
  return wallet.value;
}

class Terminal {
  state: TerminalState;
  receipts: string[] = [];
  /** tx_hash paragonów odrzuconych offline (FORK_REJECTED) — wysyłane w SyncUpload.rejected_tx_hashes. */
  rejected: string[] = [];
  constructor(readonly ctx: MerchantContext) {
    this.state = createTerminalState(ctx.merchantId, ctx.districtId);
  }

  /** Nowy stan terminala; punkt aktywowany raz na test (ten sam klucz, jak jeden telefon w sklepie). */
  static async open(merchantId: number): Promise<Terminal> {
    return new Terminal(enrolled.get(merchantId) ?? (await activateTerminal(merchantId)));
  }

  /** Pełna wymiana 2 kodów QR. Zwraca nowy stan portfela klienta i wynik terminala. */
  async pay(
    wallet: ClientWalletState,
    device: Device,
    amountGrosze: number,
    category: ProductCategory = ProductCategory.CATEGORY_FOOD,
    prescriptionId?: string,
  ): Promise<{ wallet: ClientWalletState; result: CommitResult }> {
    clock += 60; // kolejne transakcje rozciągnięte w czasie (zegar sklepu)
    const req = await merchantCreateRequest(this.ctx, this.state, { amountGrosze, category }, clock, clock * 1000);
    this.state = req.nextState;

    const prompt = await clientParseRequest(wallet, req.qrText, trust, clock);
    if (!prompt.ok) throw new Error(`clientParseRequest: ${prompt.error}`);
    const signed = await clientProcessRequestAndSign(
      wallet,
      prompt.value,
      device.client,
      { prescriptionId },
      clock * 1000,
    );

    const result = await merchantVerifyAndCommit(this.ctx, this.state, signed.qrText, trust, clock, clock * 1000);
    this.state = result.nextState;
    if (result.logEntry) {
      this.receipts.push(result.logEntry.receiptEnvelopeB64Url);
      if (result.logEntry.status === "FORK_REJECTED") this.rejected.push(result.logEntry.txHashHex);
    }
    return { wallet: signed.nextWallet, result };
  }

  async syncBody(): Promise<Buffer> {
    return Buffer.from(
      await buildSyncUpload(this.ctx, this.receipts, flowCountsToEdges(this.state.flowCounts), this.rejected),
    );
  }
}

async function postSync(body: Buffer) {
  return app.inject({
    method: "POST",
    url: "/api/sync",
    headers: { "content-type": "application/octet-stream" },
    payload: body,
  });
}

async function sync(terminal: Terminal): Promise<SyncResponse> {
  const res = await postSync(await terminal.syncBody());
  expect(res.statusCode, res.body).toBe(200);
  return res.json<SyncResponse>();
}

async function telemetry(): Promise<TelemetryDashboardResponse> {
  const res = await app.inject({ method: "GET", url: "/api/dashboard/telemetry", headers: STAFF_AUTH });
  expect(res.statusCode).toBe(200);
  return res.json<TelemetryDashboardResponse>();
}

/** Atak Rollback: ten sam klucz, cofnięty stan, wyrzucony niesiony Gossip. */
const rollback = (snapshot: ClientWalletState): ClientWalletState => ({
  ...structuredClone(snapshot),
  carriedGossipB64Url: null,
  pendingTx: null,
});

const settledOf = (t: TelemetryDashboardResponse, merchantId: number) =>
  t.settlements.find((s) => s.merchantId === merchantId)!;

// ---------------------------------------------------------------------------

describe("Katalog i aktywacja terminali", () => {
  const directory = async () =>
    (await app.inject({ method: "GET", url: "/api/merchants/directory" })).json<MerchantDirectoryResponse>();
  const newPubkey = async () => toBase64Url(await exportRawPubKey((await generateDeviceKeyPair()).publicKey));

  it("katalog zawiera tylko aktywowane terminale i przypięty klucz CA", async () => {
    const empty = await directory();
    expect(empty.caPubkeyB64Url).toBe(CA_PUBKEY_B64URL);
    expect(empty.merchants).toEqual([]);

    await activateTerminal(2);
    const body = await directory();
    expect(body.merchants.map((m) => m.merchantId)).toEqual([2]);
    expect(body.merchants[0]).toMatchObject({ name: "Sklep Spożywczy Kłos", districtName: "Mokotów" });
    expect(body.merchants[0]).not.toHaveProperty("privateKeyJwk");
  });

  it("kod jest jednorazowy, przypisany do punktu, wygasa i blokuje się po 5 błędach", async () => {
    const code = await issueActivationCode(2);
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    // Kod Kłosa nie aktywuje Piekarni Róg.
    expect((await enroll(3, code, await newPubkey())).statusCode).toBe(403);
    // Wielkość liter i myślnik bez znaczenia; drugi raz ten sam kod -> 403.
    expect((await enroll(2, code.toLowerCase().replace("-", " "), await newPubkey())).statusCode).toBe(200);
    expect((await enroll(2, code, await newPubkey())).json()).toMatchObject({ code: "INVALID_ACTIVATION_CODE" });

    const expiring = await issueActivationCode(4);
    clock += 24 * 3600;
    expect((await enroll(4, expiring, await newPubkey())).statusCode).toBe(403);

    const guessed = await issueActivationCode(5);
    for (let i = 0; i < 5; i++) expect((await enroll(5, "AAAA-AAAA", await newPubkey())).statusCode).toBe(403);
    expect((await enroll(5, guessed, await newPubkey())).statusCode).toBe(403);

    expect((await enroll(DEMO_MERCHANTS.length + 1, guessed, await newPubkey())).statusCode).toBe(404);
    expect((await enroll(6, await issueActivationCode(6), "nie-klucz")).statusCode).toBe(400);
  });

  it("wydawanie kodów i stan aktywacji tylko dla sztabu", async () => {
    const noAuth = await app.inject({ method: "POST", url: "/api/admin/merchants/2/activation-code" });
    expect(noAuth.statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/api/admin/merchants" })).statusCode).toBe(401);

    await activateTerminal(1);
    await issueActivationCode(6);
    const res = await app.inject({ method: "GET", url: "/api/admin/merchants", headers: STAFF_AUTH });
    const status = res.json<AdminMerchantsResponse>().merchants;
    expect(status).toHaveLength(DEMO_MERCHANTS.length);
    expect(status.find((m) => m.merchantId === 1)).toMatchObject({
      enrolledAtSec: clock,
      activationCodeExpiresAtSec: null,
    });
    expect(status.find((m) => m.merchantId === 6)).toMatchObject({ enrolledAtSec: null });
    expect(status.find((m) => m.merchantId === 6)!.activationCodeExpiresAtSec).toBeGreaterThan(clock);
  });

  it("ponowna aktywacja podmienia klucz: stary telefon nie rozliczy już paczki", async () => {
    const phone = await newDevice("honest");
    const wallet = await issueWallet(phone);
    const oldTerminal = await Terminal.open(2);
    await oldTerminal.pay(wallet, phone, 1000);

    enrolled.delete(2);
    const res = await enroll(2, await issueActivationCode(2), await newPubkey());
    expect(res.json<EnrollMerchantResponse>().merchant.merchantId).toBe(2);
    expect((await postSync(await oldTerminal.syncBody())).statusCode).toBe(401);
  });

  it("terminal z kluczem spoza Centrali (np. wyciągniętym z aplikacji) nie rozliczy paczki", async () => {
    const keys = await generateDeviceKeyPair();
    const forged = new Terminal({ merchantId: 2, districtId: 1, privateKey: keys.privateKey });
    expect((await postSync(await forged.syncBody())).statusCode).toBe(401);
  });
});

describe("Certyfikaty: jeden główny telefon na PESEL", () => {
  it("drugie urządzenie bez zwrotu -> 409 ACTIVE_LEASE_CONFLICT; po revoke handover działa", async () => {
    const phoneA = await newDevice("honest");
    const phoneB = await newDevice("honest");
    const walletA = await issueWallet(phoneA);

    const conflict = await issueRaw(phoneB);
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json().code).toBe(ErrorCode.ACTIVE_LEASE_CONFLICT);

    // Odnowienie na tym samym telefonie jest dozwolone (ten sam wallet_id, bez nowego limitu).
    const renewed = await issueWallet(phoneA);
    expect(renewed.walletId).toBe(walletA.walletId);

    const revoke = await app.inject({
      method: "POST",
      url: "/api/certificates/revoke",
      payload: { peselHash: citizen("honest").peselHash, walletId: renewed.walletId },
    });
    expect(revoke.json()).toMatchObject({ revoked: true, revokedAtSec: T0 });

    const walletB = await issueWallet(phoneB);
    expect(walletB.clientPubkeyB64Url).toBe(toBase64Url(phoneB.client.publicKeyRaw));
  });

  it("po wygaśnięciu 7-dniowego certyfikatu zgubionego telefonu nowy telefon dostaje certyfikat", async () => {
    await issueWallet(await newDevice("senior"));
    clock = T0 + 7 * 24 * 3600 + 1;
    const res = await issueRaw(await newDevice("senior"));
    expect(res.statusCode).toBe(200);
  });

  describe("limit zmian telefonu (jedna zmiana, dopóki poprzedni certyfikat jest ważny offline)", () => {
    const revokeWallet = (walletId: string) =>
      app.inject({
        method: "POST",
        url: "/api/certificates/revoke",
        payload: { peselHash: citizen("honest").peselHash, walletId },
      });

    it("druga zmiana telefonu w oknie ważności -> 429 HANDOVER_LIMIT_EXCEEDED z Retry-After; po wygaśnięciu działa", async () => {
      const walletA = await issueWallet(await newDevice("honest"));
      expect((await revokeWallet(walletA.walletId)).json()).toMatchObject({ revoked: true });

      clock = T0 + 3600;
      const walletB = await issueWallet(await newDevice("honest")); // pierwsza zmiana: dozwolona
      expect((await revokeWallet(walletB.walletId)).json()).toMatchObject({ revoked: true });

      clock = T0 + 7200;
      const phoneC = await newDevice("honest");
      const blocked = await issueRaw(phoneC);
      expect(blocked.statusCode).toBe(429);
      const retryAtSec = T0 + 7 * 24 * 3600; // wygaśnięcie certyfikatu telefonu A
      expect(blocked.json()).toMatchObject({ code: ErrorCode.HANDOVER_LIMIT_EXCEEDED, retryAtSec });
      expect(blocked.headers["retry-after"]).toBe(String(retryAtSec - clock));

      // Odrzucone żądanie nie zostawiło certyfikatu dla telefonu C ani nie ruszyło dzierżawy.
      clock = retryAtSec - 1;
      expect((await issueRaw(phoneC)).statusCode).toBe(429);

      clock = retryAtSec; // certyfikat A wygasł -> miejsce wolne
      expect((await issueRaw(phoneC)).statusCode).toBe(200);
    });

    it("odnowienie na tym samym telefonie nie jest zmianą telefonu", async () => {
      const phoneA = await newDevice("honest");
      const walletA = await issueWallet(phoneA);
      await issueWallet(phoneA);
      const renewed = await issueWallet(phoneA);
      expect((await revokeWallet(renewed.walletId)).json()).toMatchObject({ revoked: true });

      expect((await issueRaw(await newDevice("honest"))).statusCode).toBe(200);
      expect(walletA.walletId).toBe(renewed.walletId);
    });

    it("wygasły certyfikat zgubionego telefonu nie zajmuje miejsca", async () => {
      const walletA = await issueWallet(await newDevice("honest"));
      await revokeWallet(walletA.walletId);
      await issueWallet(await newDevice("honest"));

      clock = T0 + 7 * 24 * 3600 + 1; // oba certyfikaty wygasły
      expect((await issueRaw(await newDevice("honest"))).statusCode).toBe(200);
    });

    it("limit jest per PESEL: zmiany telefonu jednej osoby nie blokują innej", async () => {
      const walletA = await issueWallet(await newDevice("honest"));
      await revokeWallet(walletA.walletId);
      const walletB = await issueWallet(await newDevice("honest"));
      await revokeWallet(walletB.walletId);
      expect((await issueRaw(await newDevice("honest"))).statusCode).toBe(429);

      expect((await issueRaw(await newDevice("senior"))).statusCode).toBe(200);
    });
  });

  describe("odnowienie na tym samym telefonie nie tworzy nowego portfela", () => {
    const revokeWallet = (profileId: DemoProfileId, walletId: string) =>
      app.inject({
        method: "POST",
        url: "/api/certificates/revoke",
        payload: { peselHash: citizen(profileId).peselHash, walletId },
      });

    it("odnowienie: ten sam wallet_id, przedłużona ważność; nowy portfel dopiero po wygaśnięciu", async () => {
      const phone = await newDevice("honest");
      const first = await issueWallet(phone);

      clock = T0 + 5 * 24 * 3600;
      const renewed = await issueWallet(phone);
      expect(renewed.walletId).toBe(first.walletId);
      expect(renewed.validUntilSec).toBe(clock + 7 * 24 * 3600);

      clock = renewed.validUntilSec; // portfel wygasł -> nowy z pełnym limitem
      const fresh = await issueWallet(phone);
      expect(fresh.walletId).not.toBe(first.walletId);
    });

    it("zwrot i ponowne pobranie na tym samym telefonie przywraca ten sam portfel (aktywny, nie unieważniony)", async () => {
      const phone = await newDevice("honest");
      const first = await issueWallet(phone);
      expect((await revokeWallet("honest", first.walletId)).json()).toMatchObject({ revoked: true });

      const again = await issueWallet(phone);
      expect(again.walletId).toBe(first.walletId);
      // Wiersz dzierżawy znów aktywny: drugi telefon dostaje 409, a zwrot znowu działa.
      expect((await issueRaw(await newDevice("honest"))).statusCode).toBe(409);
      expect((await revokeWallet("honest", again.walletId)).json()).toMatchObject({ revoked: true });
    });

    it("atak: zwrot + ponowne pobranie i wydawanie na obu certyfikatach -> fork tego samego portfela", async () => {
      const phone = await newDevice("fraud");
      const oldCertWallet = await issueWallet(phone);
      await revokeWallet("fraud", oldCertWallet.walletId);
      const newCertWallet = await issueWallet(phone); // oszust liczył na drugie 300 zł
      expect(newCertWallet.walletId).toBe(oldCertWallet.walletId);
      // Oszust nie przenosi stanu (świeży portfel z nowego certyfikatu), więc tx_seq znów zaczyna się od 1.
      expect(newCertWallet.txSeq).toBe(0);

      const klos = await Terminal.open(2);
      const wola = await Terminal.open(5);
      expect((await klos.pay(oldCertWallet, phone, 8000)).result.ok).toBe(true);
      expect((await wola.pay(newCertWallet, phone, 8000)).result.ok).toBe(true); // offline, bez gossipu
      await sync(klos);
      await sync(wola);

      const t = await telemetry();
      expect(t.detectedForks).toHaveLength(1);
      expect(t.detectedForks[0]).toMatchObject({
        walletId: oldCertWallet.walletId,
        conflictingSeq: 1,
        displayName: "Oszust",
      });
    });

    it("klient przenosi stan wydatków przy odnowieniu (bez fałszywego forka)", async () => {
      const phone = await newDevice("honest");
      let wallet = await issueWallet(phone);
      const klos = await Terminal.open(2);
      wallet = (await klos.pay(wallet, phone, 3000)).wallet;

      const res = await issueRaw(phone);
      const renewed = await createClientWalletState(
        "honest",
        res.json<IssueCertResponse>(),
        phone.client,
        trust,
        wallet,
      );
      if (!renewed.ok) throw new Error(renewed.error);
      expect(renewed.value).toMatchObject({ walletId: wallet.walletId, txSeq: 1, cumulativeSpentGrosze: 3000 });
      expect(renewed.value.prevTxHashHex).toBe(wallet.prevTxHashHex);

      wallet = (await klos.pay(renewed.value, phone, 2000)).wallet;
      expect(wallet).toMatchObject({ txSeq: 2, cumulativeSpentGrosze: 5000 });
      await sync(klos);
      expect((await telemetry()).detectedForks).toHaveLength(0);
    });
  });

  it("senior dostaje podpisaną e-Receptę; nieznany PESEL -> 404, zły klucz -> 400", async () => {
    const res = await issueRaw(await newDevice("senior"));
    expect(res.json<IssueCertResponse>().prescriptionsB64Url).toHaveLength(1);

    const unknown = await app.inject({
      method: "POST",
      url: "/api/certificates/issue",
      payload: { peselHash: "00".repeat(32), clientPubkeyB64Url: toBase64Url(new Uint8Array(65)) },
    });
    expect(unknown.statusCode).toBe(404);

    const badKey = await app.inject({
      method: "POST",
      url: "/api/certificates/issue",
      payload: { peselHash: citizen("honest").peselHash, clientPubkeyB64Url: toBase64Url(new Uint8Array(65)) },
    });
    expect(badKey.statusCode).toBe(400);
  });
});

describe("POST /api/sync + telemetria (CUJ 4)", () => {
  it("nieprzechwycony offline double-spend Mokotów/Wola: fork z kontem bankowym, idempotentny resync, przepływy", async () => {
    const fraudPhone = await newDevice("fraud");
    const honestPhone = await newDevice("honest");
    let fraud = await issueWallet(fraudPhone);
    let honest = await issueWallet(honestPhone);
    const klos = await Terminal.open(2); // Mokotów
    const marketWola = await Terminal.open(5); // Wola

    const snapshot = structuredClone(fraud);
    const first = await klos.pay(fraud, fraudPhone, 8000);
    expect(first.result.ok).toBe(true);

    // Uczciwy klient przenosi gossip z Mokotowa na Wolę (1 przejście dzielnic).
    honest = (await klos.pay(honest, honestPhone, 1500, ProductCategory.CATEGORY_WATER)).wallet;
    honest = (await marketWola.pay(honest, honestPhone, 2000, ProductCategory.CATEGORY_FOOD)).wallet;

    // Oszust cofa aplikację i płaci w Punkcie Wody (Wola), do którego żaden klient nie doniósł jeszcze gossipu.
    const punktWody = await Terminal.open(6);
    fraud = rollback(snapshot);
    const second = await punktWody.pay(fraud, fraudPhone, 8000, ProductCategory.CATEGORY_WATER);
    expect(second.result.ok).toBe(true); // offline nie dało się tego wykryć

    expect(await sync(klos)).toMatchObject({ acceptedReceipts: 2, newForksDetected: 0, invalidRejected: 0 });
    expect(await sync(marketWola)).toMatchObject({ acceptedReceipts: 1, newForksDetected: 0 });
    const body = await punktWody.syncBody();
    expect((await postSync(body)).json<SyncResponse>()).toMatchObject({ acceptedReceipts: 1, newForksDetected: 1 });

    // Retry tych samych bajtów: idempotentny, bez nowych forków i bez podwójnych przepływów.
    const retry = (await postSync(body)).json<SyncResponse>();
    expect(retry).toMatchObject({ acceptedReceipts: 0, duplicateIgnored: 1, newForksDetected: 0 });

    const t = await telemetry();
    expect(t.detectedForks).toHaveLength(1);
    expect(t.detectedForks[0]).toMatchObject({
      displayName: "Oszust",
      bankAccountId: citizen("fraud").bankAccountId,
      conflictingSeq: 1,
      merchantA: "Sklep Spożywczy Kłos",
      merchantB: "Punkt Wody",
    });
    // Fundusz gwarancyjny: oba sklepy przyjęły paragon offline w dobrej wierze -> oba dostają wypłatę,
    // a kwoty z konfliktu są oznaczone do windykacji od oszusta.
    expect(settledOf(t, 2)).toMatchObject({
      txCount: 2,
      totalGrosze: 9500,
      fundGuaranteedGrosze: 8000,
      rejectedTxCount: 0,
    });
    expect(settledOf(t, 6)).toMatchObject({
      txCount: 1,
      totalGrosze: 8000,
      fundGuaranteedGrosze: 8000,
      rejectedTxCount: 0,
    });
    expect(settledOf(t, 5)).toMatchObject({ txCount: 1, totalGrosze: 2000, fundGuaranteedGrosze: 0 });
    expect(t.detectedForks[0]!.amountGrosze).toBe(8000);

    expect(t.districtFlows).toEqual([{ fromDistrict: "Mokotów", toDistrict: "Wola", crossingCount: 1 }]);
    expect(t.districtConsumption).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          districtName: "Mokotów",
          category: ProductCategory.CATEGORY_FOOD,
          totalGrosze: 8000,
        }),
        expect.objectContaining({ districtName: "Wola", category: ProductCategory.CATEGORY_WATER, totalGrosze: 8000 }),
        expect.objectContaining({
          districtName: "Mokotów",
          category: ProductCategory.CATEGORY_WATER,
          totalGrosze: 1500,
        }),
        expect.objectContaining({ districtName: "Wola", category: ProductCategory.CATEGORY_FOOD, totalGrosze: 2000 }),
      ]),
    );
  });

  it("CUJ 3: paragon odrzucony offline (FORK_DETECTED) trafia do audytu, ale sklep nie dostaje za niego wypłaty", async () => {
    const fraudPhone = await newDevice("fraud");
    const honestPhone = await newDevice("honest");
    let fraud = await issueWallet(fraudPhone);
    let honest = await issueWallet(honestPhone);
    const klos = await Terminal.open(2);
    const rog = await Terminal.open(3);

    const snapshot = structuredClone(fraud);
    expect((await klos.pay(fraud, fraudPhone, 8000)).result.ok).toBe(true);
    honest = (await klos.pay(honest, honestPhone, 1000)).wallet;
    honest = (await rog.pay(honest, honestPhone, 500)).wallet;

    fraud = rollback(snapshot);
    const blocked = await rog.pay(fraud, fraudPhone, 8000);
    expect(blocked.result.ok).toBe(false);
    if (!blocked.result.ok) expect(blocked.result.error).toBe(ErrorCode.FORK_DETECTED);

    // Róg synchronizuje PIERWSZY — kolejność nie ma znaczenia: decyduje status z terminala.
    expect(rog.rejected).toHaveLength(1);
    await sync(rog);
    await sync(klos);
    const t = await telemetry();
    expect(t.detectedForks).toHaveLength(1);
    expect(t.detectedForks[0]).toMatchObject({ displayName: "Oszust", conflictingSeq: 1 });
    expect(settledOf(t, 2)).toMatchObject({ totalGrosze: 9000, fundGuaranteedGrosze: 8000, rejectedTxCount: 0 });
    expect(settledOf(t, 3)).toMatchObject({
      txCount: 1,
      totalGrosze: 500,
      fundGuaranteedGrosze: 0,
      rejectedTxCount: 1,
    });
  });

  it("CUJ 2: klon e-Recepty wydany w dwóch aptekach offline -> 1 klon (bez dublowania jako fork), oba wydania w zużyciu", async () => {
    const seniorPhone = await newDevice("senior");
    let senior = await issueWallet(seniorPhone);
    const rxId = senior.prescriptions[0]!.prescriptionId;
    const aptekaCentrum = await Terminal.open(1);
    const aptekaWola = await Terminal.open(4);

    const snapshot = structuredClone(senior);
    const first = await aptekaCentrum.pay(senior, seniorPhone, 0, ProductCategory.CATEGORY_PRESCRIPTION, rxId);
    expect(first.result.ok).toBe(true);
    senior = rollback(snapshot);
    const clone = await aptekaWola.pay(senior, seniorPhone, 0, ProductCategory.CATEGORY_PRESCRIPTION, rxId);
    expect(clone.result.ok).toBe(true); // bez nośnika gossipu klon przechodzi offline

    await sync(aptekaCentrum);
    const res = await sync(aptekaWola);
    expect(res).toMatchObject({ acceptedReceipts: 1, newRxClonesDetected: 1 });

    const t = await telemetry();
    expect(t.rxClones).toEqual([
      {
        rxNullifierHex: expect.stringMatching(/^[0-9a-f]{16}$/),
        merchantA: "Apteka Centrum",
        merchantB: "Apteka Wola",
      },
    ]);
    expect(t.detectedForks).toHaveLength(0); // ta sama e-Recepta = klon, nie „podwójne wydanie pieniędzy”
    // Lek fizycznie wydano dwa razy — zużycie dla sztabu liczy oba wydania.
    const rxConsumption = t.districtConsumption.filter((c) => c.category === ProductCategory.CATEGORY_PRESCRIPTION);
    expect(rxConsumption).toEqual([
      expect.objectContaining({ districtName: "Mokotów", txCount: 1 }),
      expect.objectContaining({ districtName: "Wola", txCount: 1 }),
    ]);
  });

  it("trzy sprzeczne paragony jednego portfela -> 2 forki, każdy w parze z pierwszym paragonem", async () => {
    const fraudPhone = await newDevice("fraud");
    const honestPhone = await newDevice("honest");
    const snapshot = await issueWallet(fraudPhone);
    let honest = await issueWallet(honestPhone);
    const klos = await Terminal.open(2);
    const rog = await Terminal.open(3);
    const punktWody = await Terminal.open(6);

    await klos.pay(structuredClone(snapshot), fraudPhone, 8000);
    honest = (await klos.pay(honest, honestPhone, 1000)).wallet;
    honest = (await rog.pay(honest, honestPhone, 1000)).wallet;
    expect((await rog.pay(rollback(snapshot), fraudPhone, 8000)).result.ok).toBe(false);
    expect((await punktWody.pay(rollback(snapshot), fraudPhone, 8000)).result.ok).toBe(true);

    await sync(klos);
    await sync(rog);
    expect(await sync(punktWody)).toMatchObject({ newForksDetected: 1 });

    const t = await telemetry();
    expect(t.detectedForks.map((f) => `${f.merchantA}|${f.merchantB}`).sort()).toEqual([
      "Sklep Spożywczy Kłos|Piekarnia Róg",
      "Sklep Spożywczy Kłos|Punkt Wody",
    ]);
  });

  it("stary wallet_id po zmianie telefonu nadal mapuje się na konto bankowe przy forku", async () => {
    const oldPhone = await newDevice("fraud");
    let oldWallet = await issueWallet(oldPhone);
    // Handover online na nowy telefon; stary certyfikat nadal ważny offline do końca 7 dni.
    await app.inject({
      method: "POST",
      url: "/api/certificates/revoke",
      payload: { peselHash: citizen("fraud").peselHash, walletId: oldWallet.walletId },
    });
    await issueWallet(await newDevice("fraud"));

    const klos = await Terminal.open(2);
    const wola = await Terminal.open(5);
    const snapshot = structuredClone(oldWallet);
    oldWallet = (await klos.pay(oldWallet, oldPhone, 5000)).wallet;
    await wola.pay(rollback(snapshot), oldPhone, 5000);
    await sync(klos);
    await sync(wola);

    const [fork] = (await telemetry()).detectedForks;
    expect(fork).toMatchObject({ walletId: oldWallet.walletId, bankAccountId: citizen("fraud").bankAccountId });
  });

  it("odrzuca sfałszowaną paczkę i cudze paragony", async () => {
    const phone = await newDevice("honest");
    const wallet = await issueWallet(phone);
    const klos = await Terminal.open(2);
    await klos.pay(wallet, phone, 1000);

    const tampered = await klos.syncBody();
    tampered[tampered.length - 1] ^= 0x01; // zmiana 1 bajtu podpisu terminala
    expect((await postSync(tampered)).statusCode).toBe(401);

    // Piekarnia Róg próbuje rozliczyć paragon Kłosa.
    const rog = await Terminal.open(3);
    rog.receipts = [...klos.receipts];
    expect(await sync(rog)).toMatchObject({ acceptedReceipts: 0, invalidRejected: 1 });

    const empty = await app.inject({ method: "POST", url: "/api/sync", payload: { a: 1 } });
    expect(empty.statusCode).toBe(415);
  });

  it("panel sztabu wymaga tokenu; endpointy klienta i terminala nie", async () => {
    const get = (url: string, headers: Record<string, string> = {}) => app.inject({ method: "GET", url, headers });

    const bad: Record<string, string>[] = [{}, { authorization: "Bearer zly-token" }, { authorization: STAFF_TOKEN }];
    for (const headers of bad) {
      const res = await get("/api/dashboard/telemetry", headers);
      expect(res.statusCode).toBe(401);
      expect(res.json()).toMatchObject({ error: "UNAUTHORIZED" });
      expect(res.body).not.toContain("bankAccountId");
    }
    expect((await get("/api/dashboard/telemetry?x=1")).statusCode).toBe(401);
    expect((await get("/api/admin/cokolwiek")).statusCode).toBe(401);
    expect((await get("/api/dashboard/telemetry", STAFF_AUTH)).statusCode).toBe(200);

    expect((await get("/api/health")).statusCode).toBe(200);
    expect((await get("/api/merchants/directory")).statusCode).toBe(200);
    expect(await issueWallet(await newDevice("honest"))).toBeDefined();
  });

  it("panelu sztabu nie da się obejść ścieżką z kodowaniem %xx (router dekoduje przed dopasowaniem)", async () => {
    const cases: Array<{ method: "GET" | "POST"; url: string }> = [
      { method: "GET", url: "/api/%64ashboard/telemetry" },
      { method: "GET", url: "/api/%64%61%73%68%62%6f%61%72%64/telemetry" },
      { method: "GET", url: "/api/dashboard/%74elemetry" },
      { method: "GET", url: "/api/%61dmin/merchants" },
      { method: "GET", url: "/api/adm%69n/merchants?x=1" },
      { method: "POST", url: "/api/%61dmin/merchants/1/activation-code" },
      { method: "POST", url: "/api/%61dmin/merchants/activation-codes/batch" },
      { method: "POST", url: "/api/%61dmin/demo/reset" },
    ];
    for (const { method, url } of cases) {
      const res = await app.inject({ method, url, payload: method === "POST" ? {} : undefined });
      expect(res.statusCode, `${method} ${url}`).toBe(401);
      expect(res.body).not.toContain("activationCode");
      expect(res.body).not.toContain("bankAccountId");
    }
    // Te same zakodowane ścieżki z tokenem trafiają do właściwego handlera (dowód, że routing je dopasowuje).
    const ok = await app.inject({ method: "GET", url: "/api/%64ashboard/telemetry", headers: STAFF_AUTH });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toHaveProperty("settlements");
  });

  it("każda zarejestrowana trasa /api/admin/* i /api/dashboard/* wymaga tokenu sztabu", async () => {
    // Lista tras zebrana z buildApp: nowe trasy sztabu automatycznie trafiają do tego testu.
    const collected: Array<{ method: string; url: string }> = [];
    const { app: listing } = await buildApp({
      dbPath: ":memory:",
      staffToken: STAFF_TOKEN,
      onRoute: (r) => collected.push(r),
    });
    await listing.close();

    const protectedRoutes = collected.filter(
      (r) => (r.url.startsWith("/api/admin/") || r.url.startsWith("/api/dashboard/")) && r.method !== "HEAD",
    );
    expect(protectedRoutes.length).toBeGreaterThanOrEqual(5);
    for (const r of protectedRoutes) {
      const url = r.url.replace(/:[A-Za-z]+/g, "1");
      const method = r.method as "GET" | "POST";
      const res = await app.inject({ method, url, payload: method === "POST" ? {} : undefined });
      expect(res.statusCode, `${r.method} ${r.url}`).toBe(401);
    }
  });

  it("odrzuca paragony z cumulative > max_total, e-Recepty spoza apteki, łapie sprytnego oszusta (tx_seq 1->2->3->4) i zachowuje kolejność chronologiczną", async () => {
    const klos = await Terminal.open(2); // Mokotów (GROCERY)
    const wola = await Terminal.open(5); // Wola (GROCERY)
    const aptekaCentrum = await Terminal.open(1); // Mokotów (PHARMACY)
    const aptekaWola = await Terminal.open(4); // Wola (PHARMACY)

    // 1. Sfałszowany paragon z cumulative_spent_grosze > max_total_grosze -> invalidRejected = 1
    const fraudPhone = await newDevice("fraud");
    const fraudWallet = await issueWallet(fraudPhone);
    const overTotalPayload = pb.PaymentReceipt.encode({
      wallet_cert: envelopeFromB64Url(fraudWallet.walletCertEnvelopeB64Url),
      merchant_id: 2,
      merchant_nonce: randomBytes(8),
      amount_grosze: 5000,
      cumulative_spent_grosze: 35_000,
      category: ProductCategory.CATEGORY_FOOD,
      tx_seq: 1,
      prev_tx_hash: new Uint8Array(8),
      merchant_timestamp_sec: clock,
    }).finish();
    const overTotalEnv = await createSignedEnvelope(
      PayloadType.PAYLOAD_PAYMENT_RECEIPT,
      0,
      fraudPhone.client.publicKeyRaw,
      overTotalPayload,
      fraudPhone.client.privateKey,
    );
    const badTotalBody = Buffer.from(await buildSyncUpload(klos.ctx, [envelopeToB64Url(overTotalEnv)], []));
    expect((await postSync(badTotalBody)).json<SyncResponse>()).toMatchObject({
      acceptedReceipts: 0,
      invalidRejected: 1,
    });

    // 2. Paragon e-Recepty ze sklepu spożywczego -> invalidRejected = 1
    const seniorPhone = await newDevice("senior");
    const seniorWallet = await issueWallet(seniorPhone);
    const rxPayload = pb.PaymentReceipt.encode({
      wallet_cert: envelopeFromB64Url(seniorWallet.walletCertEnvelopeB64Url),
      merchant_id: 2,
      merchant_nonce: randomBytes(8),
      amount_grosze: 0,
      cumulative_spent_grosze: 0,
      category: ProductCategory.CATEGORY_PRESCRIPTION,
      tx_seq: 1,
      prev_tx_hash: new Uint8Array(8),
      prescription_cert: envelopeFromB64Url(seniorWallet.prescriptions[0]!.envelopeB64Url),
      merchant_timestamp_sec: clock,
    }).finish();
    const rxEnv = await createSignedEnvelope(
      PayloadType.PAYLOAD_PAYMENT_RECEIPT,
      0,
      seniorPhone.client.publicKeyRaw,
      rxPayload,
      seniorPhone.client.privateKey,
    );
    const badRxBody = Buffer.from(await buildSyncUpload(klos.ctx, [envelopeToB64Url(rxEnv)], []));
    expect((await postSync(badRxBody)).json<SyncResponse>()).toMatchObject({
      acceptedReceipts: 0,
      invalidRejected: 1,
    });

    // 3. Sprytny oszust: tx_seq 1->2 z zamrożonym cumulative_spent=8000 w dwóch sklepach -> wykryty fork i fund_guaranteed!
    await klos.pay(structuredClone(fraudWallet), fraudPhone, 8000);
    const manipulated: ClientWalletState = {
      ...fraudWallet,
      txSeq: 1,
      cumulativeSpentGrosze: 0,
      carriedGossipB64Url: null,
      pendingTx: null,
    };
    await wola.pay(manipulated, fraudPhone, 8000);
    // Odwrócona kolejność syncu (Wola pierwsza, potem Kłos) -> merchantA nadal chronologicznie Kłos!
    await sync(wola);
    expect(await sync(klos)).toMatchObject({ newForksDetected: 1 });

    // 4. Klon e-Recepty przy odwróconej kolejności syncu (Apteka Wola pierwsza) -> merchantA = Apteka Centrum
    const rxId = seniorWallet.prescriptions[0]!.prescriptionId;
    await aptekaCentrum.pay(structuredClone(seniorWallet), seniorPhone, 0, ProductCategory.CATEGORY_PRESCRIPTION, rxId);
    await aptekaWola.pay(structuredClone(seniorWallet), seniorPhone, 0, ProductCategory.CATEGORY_PRESCRIPTION, rxId);
    await sync(aptekaWola);
    await sync(aptekaCentrum);

    const t = await telemetry();
    expect(t.detectedForks).toHaveLength(1);
    expect(t.detectedForks[0]).toMatchObject({
      merchantA: "Sklep Spożywczy Kłos",
      merchantB: "Market Wola",
      conflictingSeq: 2,
    });
    expect(settledOf(t, 2).fundGuaranteedGrosze).toBe(8000);
    expect(settledOf(t, 5).fundGuaranteedGrosze).toBe(8000);
    expect(t.rxClones[0]).toMatchObject({
      merchantA: "Apteka Centrum",
      merchantB: "Apteka Wola",
    });
  });

  it("batch activation codes i demo reset działają tylko ze sztabem (401 bez tokenu, 403 w produkcji)", async () => {
    // Bez tokenu -> 401
    expect((await app.inject({ method: "POST", url: "/api/admin/merchants/activation-codes/batch" })).statusCode).toBe(
      401,
    );
    expect((await app.inject({ method: "POST", url: "/api/admin/demo/reset" })).statusCode).toBe(401);

    // Aktywuj punkt 1, potem batch dla nieaktywnych -> powinno wygenerować 5 kodów (2..6)
    await activateTerminal(1);
    const batchRes = await app.inject({
      method: "POST",
      url: "/api/admin/merchants/activation-codes/batch",
      headers: STAFF_AUTH,
      payload: { onlyUnenrolled: true },
    });
    expect(batchRes.statusCode).toBe(200);
    const batch = batchRes.json<BatchActivationCodesResponse>();
    expect(batch.codes.map((c) => c.merchantId)).toEqual(
      DEMO_MERCHANTS.map((m) => m.merchantId).filter((id) => id !== 1),
    );

    // Użyj kodu z batcha do aktywacji punktu 2 i zrób transakcję
    const keys2 = await generateDeviceKeyPair();
    const pub2 = toBase64Url(await exportRawPubKey(keys2.publicKey));
    expect((await enroll(2, batch.codes[0]!.activationCode, pub2)).statusCode).toBe(200);
    await refreshTrust();
    const klos = new Terminal({ merchantId: 2, districtId: 1, privateKey: keys2.privateKey });
    const phone = await newDevice("honest");
    const wallet = await issueWallet(phone);
    await klos.pay(wallet, phone, 2000);
    await sync(klos);
    expect((await telemetry()).settlements.find((s) => s.merchantId === 2)!.txCount).toBe(1);

    // Demo reset (domyślnie resetMerchants: false) czyści transakcje i lease, ale zachowuje klucze terminali!
    const resetKeep = await app.inject({
      method: "POST",
      url: "/api/admin/demo/reset",
      headers: STAFF_AUTH,
      payload: {},
    });
    expect(resetKeep.statusCode).toBe(200);
    expect(resetKeep.json<DemoResetResponse>()).toMatchObject({ ok: true, resetMerchants: false });
    expect((await telemetry()).settlements.every((s) => s.txCount === 0)).toBe(true);
    const dirAfterKeep = await app.inject({ method: "GET", url: "/api/merchants/directory" });
    expect(dirAfterKeep.json<MerchantDirectoryResponse>().merchants.map((m) => m.merchantId)).toEqual([1, 2]);

    // Demo reset z resetMerchants: true czyści także klucze terminali i odświeża trust
    const resetAll = await app.inject({
      method: "POST",
      url: "/api/admin/demo/reset",
      headers: STAFF_AUTH,
      payload: { resetMerchants: true },
    });
    expect(resetAll.statusCode).toBe(200);
    expect(resetAll.json<DemoResetResponse>().resetMerchants).toBe(true);
    const dirAfterAll = await app.inject({ method: "GET", url: "/api/merchants/directory" });
    expect(dirAfterAll.json<MerchantDirectoryResponse>().merchants).toEqual([]);

    // W produkcji reset demo zwraca 403
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const prodReset = await app.inject({
        method: "POST",
        url: "/api/admin/demo/reset",
        headers: STAFF_AUTH,
        payload: {},
      });
      expect(prodReset.statusCode).toBe(403);
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });
});
