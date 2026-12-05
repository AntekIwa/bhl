// Testy integracyjne Centrali (moduł 18): fastify.inject + baza :memory: + pełne przepływy offline z @mtarcza/core.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  CA_PUBKEY_B64URL,
  DEMO_CITIZENS,
  DEMO_MERCHANTS,
  DEMO_MERCHANT_DIRECTORY,
  ErrorCode,
  ProductCategory,
  buildSyncUpload,
  buildTrustAnchors,
  clientParseRequest,
  clientProcessRequestAndSign,
  createClientWalletState,
  createTerminalState,
  exportRawPubKey,
  flowCountsToEdges,
  generateDeviceKeyPair,
  importJwkKeyPair,
  merchantCreateRequest,
  merchantVerifyAndCommit,
  toBase64Url,
  type ClientContext,
  type ClientWalletState,
  type CommitResult,
  type DemoProfileId,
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
let clock = T0;
let app: FastifyInstance;
let trust: TrustAnchors;

beforeEach(async () => {
  clock = T0;
  ({ app } = await buildApp({ dbPath: ":memory:", now: () => clock }));
  trust = await buildTrustAnchors(CA_PUBKEY_B64URL, DEMO_MERCHANT_DIRECTORY);
});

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
  private constructor(readonly ctx: MerchantContext) {
    this.state = createTerminalState(ctx.merchantId, ctx.districtId);
  }

  static async open(merchantId: number): Promise<Terminal> {
    const m = DEMO_MERCHANTS.find((x) => x.merchantId === merchantId)!;
    const { privateKey } = await importJwkKeyPair(m.privateKeyJwk);
    return new Terminal({ merchantId, districtId: m.districtId, privateKey });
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
    const signed = await clientProcessRequestAndSign(wallet, prompt.value, device.client, { prescriptionId }, clock * 1000);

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
  const res = await app.inject({ method: "GET", url: "/api/dashboard/telemetry" });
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

describe("GET /api/merchants/directory", () => {
  it("zwraca 6 punktów w 2 dzielnicach i przypięty klucz CA", async () => {
    const res = await app.inject({ method: "GET", url: "/api/merchants/directory" });
    const body = res.json<MerchantDirectoryResponse>();
    expect(body.caPubkeyB64Url).toBe(CA_PUBKEY_B64URL);
    expect(body.merchants).toHaveLength(6);
    expect(body.merchants[0]).not.toHaveProperty("privateKeyJwk");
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

    // Odnowienie na tym samym telefonie jest dozwolone (nowy wallet_id).
    const renewed = await issueWallet(phoneA);
    expect(renewed.walletId).not.toBe(walletA.walletId);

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
    expect(settledOf(t, 2)).toMatchObject({ txCount: 2, totalGrosze: 9500, fundGuaranteedGrosze: 8000, rejectedTxCount: 0 });
    expect(settledOf(t, 6)).toMatchObject({ txCount: 1, totalGrosze: 8000, fundGuaranteedGrosze: 8000, rejectedTxCount: 0 });
    expect(settledOf(t, 5)).toMatchObject({ txCount: 1, totalGrosze: 2000, fundGuaranteedGrosze: 0 });
    expect(t.detectedForks[0]!.amountGrosze).toBe(8000);

    expect(t.districtFlows).toEqual([{ fromDistrict: "Mokotów", toDistrict: "Wola", crossingCount: 1 }]);
    expect(t.districtConsumption).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ districtName: "Mokotów", category: ProductCategory.CATEGORY_FOOD, totalGrosze: 8000 }),
        expect.objectContaining({ districtName: "Wola", category: ProductCategory.CATEGORY_WATER, totalGrosze: 8000 }),
        expect.objectContaining({ districtName: "Mokotów", category: ProductCategory.CATEGORY_WATER, totalGrosze: 1500 }),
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
    expect(settledOf(t, 3)).toMatchObject({ txCount: 1, totalGrosze: 500, fundGuaranteedGrosze: 0, rejectedTxCount: 1 });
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
      { rxNullifierHex: expect.stringMatching(/^[0-9a-f]{16}$/), merchantA: "Apteka Centrum", merchantB: "Apteka Wola" },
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
});
