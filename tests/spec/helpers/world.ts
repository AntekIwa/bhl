// Wirtualny świat wielu telefonów i terminali + żywa instancja Centrali (:memory: SQLite).
// Umożliwia testowanie pełnych scenariuszy uczciwych i adwersarialnych (oszust oszukuje / nie oszukuje)
// oraz weryfikację bajtów na drucie i przejść stanów bez przeglądarki.
import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import {
  CA_PUBKEY_B64URL,
  DEMO_CITIZENS,
  DEMO_MERCHANTS,
  DEMO_MERCHANT_DIRECTORY,
  ProductCategory,
  buildSyncUpload,
  buildTrustAnchors,
  clientCancelPending,
  clientParseRequest,
  clientProcessRequestAndSign,
  createClientWalletState,
  createTerminalState,
  exportRawPubKey,
  flowCountsToEdges,
  generateDeviceKeyPair,
  merchantCreateRequest,
  merchantVerifyAndCommit,
  toBase64Url,
  type ActivationCodeResponse,
  type ClientContext,
  type ClientPaymentPrompt,
  type ClientWalletState,
  type CommitResult,
  type DemoCitizen,
  type DemoMerchant,
  type DemoProfileId,
  type IssueCertResponse,
  type MerchantContext,
  type MerchantDirectoryResponse,
  type Result,
  type SyncResponse,
  type TelemetryDashboardResponse,
  type TerminalState,
  type TrustAnchors,
} from "@mtarcza/core";
import { buildApp } from "../../../apps/server/src/app.js";

export const DEFAULT_T0_SEC = 1_796_500_000;
export const SPEC_STAFF_TOKEN = "spec-staff-token";
export const SPEC_STAFF_HEADERS = { authorization: `Bearer ${SPEC_STAFF_TOKEN}` } as const;

export interface HandshakeTrace {
  reqQrText: string;
  reqFrameRawBytes: number;
  reqGossipRecordCount: number;
  prompt: ClientPaymentPrompt;
  receiptQrText: string;
  receiptFrameRawBytes: number;
  commit: CommitResult;
}

export class VirtualPhone {
  readonly profileId: DemoProfileId;
  readonly citizen: DemoCitizen;
  readonly client: ClientContext;
  wallet: ClientWalletState | null = null;
  snapshot: ClientWalletState | null = null;

  constructor(profileId: DemoProfileId, citizen: DemoCitizen, client: ClientContext) {
    this.profileId = profileId;
    this.citizen = citizen;
    this.client = client;
  }

  static async create(profileId: DemoProfileId): Promise<VirtualPhone> {
    const citizen = DEMO_CITIZENS.find((c) => c.profileId === profileId);
    if (!citizen) throw new Error(`Unknown demo profile: ${profileId}`);
    const kp = await generateDeviceKeyPair(false);
    const publicKeyRaw = await exportRawPubKey(kp.publicKey);
    return new VirtualPhone(profileId, citizen, { privateKey: kp.privateKey, publicKeyRaw });
  }

  requireWallet(): ClientWalletState {
    if (!this.wallet) throw new Error(`Phone ${this.profileId} has no issued wallet`);
    return this.wallet;
  }

  takeSnapshot(): void {
    this.snapshot = structuredClone(this.requireWallet());
  }

  /** Symulacja ataku Rollback: cofa stan portfela, usuwa niesiony Gossip, zachowuje ten sam klucz prywatny. */
  rollback(): void {
    if (!this.snapshot) throw new Error(`Phone ${this.profileId} has no snapshot to rollback to`);
    this.wallet = {
      ...structuredClone(this.snapshot),
      carriedGossipB64Url: null,
      pendingTx: null,
    };
  }

  cancelPending(): void {
    this.wallet = clientCancelPending(this.requireWallet());
  }
}

export class VirtualTerminal {
  readonly meta: DemoMerchant;
  readonly ctx: MerchantContext;
  state: TerminalState;
  readonly log: Array<{
    txHashHex: string;
    receiptEnvelopeB64Url: string;
    status: "ACCEPTED" | "FORK_REJECTED";
    synced: boolean;
  }> = [];

  private constructor(meta: DemoMerchant, ctx: MerchantContext) {
    this.meta = meta;
    this.ctx = ctx;
    this.state = createTerminalState(meta.merchantId, meta.districtId);
  }

  static open(merchantId: number, privateKey: CryptoKey): VirtualTerminal {
    const meta = DEMO_MERCHANTS.find((m) => m.merchantId === merchantId);
    if (!meta) throw new Error(`Unknown merchantId: ${merchantId}`);
    return new VirtualTerminal(meta, {
      merchantId: meta.merchantId,
      districtId: meta.districtId,
      privateKey,
    });
  }

  async createRequest(amountGrosze: number, category: ProductCategory, nowSec: number) {
    const req = await merchantCreateRequest(
      this.ctx,
      this.state,
      { amountGrosze, category },
      nowSec,
      nowSec * 1000,
    );
    this.state = req.nextState;
    return req;
  }

  async verifyAndCommit(qrText: string, trust: TrustAnchors, nowSec: number): Promise<CommitResult> {
    const commit = await merchantVerifyAndCommit(
      this.ctx,
      this.state,
      qrText,
      trust,
      nowSec,
      nowSec * 1000,
    );
    this.state = commit.nextState;
    if (commit.logEntry) {
      this.log.push({
        txHashHex: commit.logEntry.txHashHex,
        receiptEnvelopeB64Url: commit.logEntry.receiptEnvelopeB64Url,
        status: commit.logEntry.status,
        synced: false,
      });
    }
    return commit;
  }

  async buildUnsyncedUpload(): Promise<{ body: Buffer; unsyncedIndices: number[] }> {
    const unsyncedIndices: number[] = [];
    const envelopes: string[] = [];
    const rejected: string[] = [];
    this.log.forEach((entry, idx) => {
      if (!entry.synced) {
        unsyncedIndices.push(idx);
        envelopes.push(entry.receiptEnvelopeB64Url);
        if (entry.status === "FORK_REJECTED") rejected.push(entry.txHashHex);
      }
    });
    const bytes = await buildSyncUpload(this.ctx, envelopes, flowCountsToEdges(this.state.flowCounts), rejected);
    return { body: Buffer.from(bytes), unsyncedIndices };
  }

  markSynced(indices: number[]): void {
    for (const i of indices) {
      if (this.log[i]) this.log[i]!.synced = true;
    }
    this.state = { ...this.state, flowCounts: {} };
  }
}

export class VirtualWorld {
  clockSec: number;
  readonly app: FastifyInstance;
  readonly db: DatabaseSync;
  trust: TrustAnchors;
  readonly terminals = new Map<number, VirtualTerminal>();

  private constructor(clockSec: number, app: FastifyInstance, db: DatabaseSync, trust: TrustAnchors) {
    this.clockSec = clockSec;
    this.app = app;
    this.db = db;
    this.trust = trust;
  }

  static async create(t0Sec = DEFAULT_T0_SEC): Promise<VirtualWorld> {
    let clockRef = t0Sec;
    const worldHolder: { world?: VirtualWorld } = {};
    const { app, ctx } = await buildApp({
      dbPath: ":memory:",
      now: () => worldHolder.world?.clockSec ?? clockRef,
      staffToken: SPEC_STAFF_TOKEN,
    });
    const dirRes = await app.inject({ method: "GET", url: "/api/merchants/directory" });
    const dir = dirRes.json<MerchantDirectoryResponse>();
    const trust = await buildTrustAnchors(CA_PUBKEY_B64URL, dir.merchants);
    const world = new VirtualWorld(t0Sec, app, ctx.db, trust);
    worldHolder.world = world;
    return world;
  }

  /** Tworzy i wydaje certyfikat dla dodatkowego testowego obywatela w bazie :memory: (np. powódź Gossipu). */
  async createExtraIssuedPhone(label: string, tier: 1 | 2 = 1): Promise<VirtualPhone> {
    const peselHash = createHash("sha256").update(`EXTRA-${label}`).digest("hex");
    const citizen: DemoCitizen = {
      profileId: "honest",
      displayName: `Extra ${label}`,
      peselHash,
      bankAccountId: `PL-EXTRA-${label}`,
      tier,
      prescriptions: [],
    };
    this.db
      .prepare("INSERT OR IGNORE INTO citizens (pesel_hash, display_name, bank_account_id, tier) VALUES (?, ?, ?, ?)")
      .run(citizen.peselHash, citizen.displayName, citizen.bankAccountId, tier);
    const kp = await generateDeviceKeyPair(false);
    const publicKeyRaw = await exportRawPubKey(kp.publicKey);
    const phone = new VirtualPhone("honest", citizen, { privateKey: kp.privateKey, publicKeyRaw });
    await this.issue(phone, tier);
    return phone;
  }

  async refreshTrust(): Promise<void> {
    const dirRes = await this.app.inject({ method: "GET", url: "/api/merchants/directory" });
    const dir = dirRes.json<MerchantDirectoryResponse>();
    this.trust = await buildTrustAnchors(CA_PUBKEY_B64URL, dir.merchants);
  }

  async close(): Promise<void> {
    await this.app.close();
  }

  advance(seconds: number): number {
    this.clockSec += seconds;
    return this.clockSec;
  }

  async terminal(merchantId: number): Promise<VirtualTerminal> {
    let term = this.terminals.get(merchantId);
    if (!term) {
      const codeRes = await this.app.inject({
        method: "POST",
        url: `/api/admin/merchants/${merchantId}/activation-code`,
        headers: SPEC_STAFF_HEADERS,
      });
      if (codeRes.statusCode !== 200) {
        throw new Error(`Activation code failed for merchant ${merchantId}: ${codeRes.statusCode} ${codeRes.body}`);
      }
      const { activationCode } = codeRes.json<ActivationCodeResponse>();
      const kp = await generateDeviceKeyPair(false);
      const pubkeyB64Url = toBase64Url(await exportRawPubKey(kp.publicKey));
      const enrollRes = await this.app.inject({
        method: "POST",
        url: "/api/merchants/enroll",
        payload: { merchantId, activationCode, pubkeyB64Url },
      });
      if (enrollRes.statusCode !== 200) {
        throw new Error(`Enroll failed for merchant ${merchantId}: ${enrollRes.statusCode} ${enrollRes.body}`);
      }
      await this.refreshTrust();
      term = VirtualTerminal.open(merchantId, kp.privateKey);
      this.terminals.set(merchantId, term);
    }
    return term;
  }

  async issueRaw(phone: VirtualPhone, tier?: 1 | 2) {
    return this.app.inject({
      method: "POST",
      url: "/api/certificates/issue",
      payload: {
        peselHash: phone.citizen.peselHash,
        clientPubkeyB64Url: toBase64Url(phone.client.publicKeyRaw),
        tier: tier ?? phone.citizen.tier,
      },
    });
  }

  async issue(phone: VirtualPhone, tier?: 1 | 2): Promise<ClientWalletState> {
    const res = await this.issueRaw(phone, tier);
    if (res.statusCode !== 200) {
      throw new Error(`Issue failed (${res.statusCode}): ${res.body}`);
    }
    const issued = res.json<IssueCertResponse>();
    const walletRes = await createClientWalletState(phone.profileId, issued, phone.client, this.trust);
    if (!walletRes.ok) {
      throw new Error(`createClientWalletState failed: ${walletRes.error} (${walletRes.detail ?? ""})`);
    }
    phone.wallet = walletRes.value;
    return walletRes.value;
  }

  async revoke(phone: VirtualPhone) {
    const wallet = phone.requireWallet();
    return this.app.inject({
      method: "POST",
      url: "/api/certificates/revoke",
      payload: {
        peselHash: phone.citizen.peselHash,
        walletId: wallet.walletId,
      },
    });
  }

  /** Pełna wymiana 2 kodów QR między telefonem a terminalem. */
  async transact(
    phone: VirtualPhone,
    merchantId: number,
    amountGrosze: number,
    category: ProductCategory = ProductCategory.CATEGORY_FOOD,
    opts: { prescriptionId?: string; stepSec?: number } = {},
  ): Promise<HandshakeTrace> {
    const term = await this.terminal(merchantId);
    this.advance(opts.stepSec ?? 30);
    const req = await term.createRequest(amountGrosze, category, this.clockSec);

    const promptRes: Result<ClientPaymentPrompt> = await clientParseRequest(
      phone.requireWallet(),
      req.qrText,
      this.trust,
      this.clockSec,
    );
    if (!promptRes.ok) {
      throw new Error(`clientParseRequest failed: ${promptRes.error} (${promptRes.detail ?? ""})`);
    }

    const signed = await clientProcessRequestAndSign(
      phone.requireWallet(),
      promptRes.value,
      phone.client,
      { prescriptionId: opts.prescriptionId },
      this.clockSec * 1000,
    );
    phone.wallet = signed.nextWallet;

    const commit = await term.verifyAndCommit(signed.qrText, this.trust, this.clockSec);
    return {
      reqQrText: req.qrText,
      reqFrameRawBytes: req.frameRawBytes,
      reqGossipRecordCount: req.gossipRecordCount,
      prompt: promptRes.value,
      receiptQrText: signed.qrText,
      receiptFrameRawBytes: signed.frameRawBytes,
      commit,
    };
  }

  async postSyncRaw(body: Buffer) {
    return this.app.inject({
      method: "POST",
      url: "/api/sync",
      headers: { "content-type": "application/octet-stream" },
      payload: body,
    });
  }

  async syncTerminal(merchantId: number): Promise<SyncResponse> {
    const term = await this.terminal(merchantId);
    const { body, unsyncedIndices } = await term.buildUnsyncedUpload();
    const res = await this.postSyncRaw(body);
    if (res.statusCode !== 200) {
      throw new Error(`Sync failed for merchant ${merchantId} (${res.statusCode}): ${res.body}`);
    }
    term.markSynced(unsyncedIndices);
    return res.json<SyncResponse>();
  }

  async syncAllTerminals(): Promise<Map<number, SyncResponse>> {
    const results = new Map<number, SyncResponse>();
    for (const [id, term] of this.terminals.entries()) {
      const hasUnsynced = term.log.some((e) => !e.synced) || Object.keys(term.state.flowCounts).length > 0;
      if (!hasUnsynced) continue;
      results.set(id, await this.syncTerminal(id));
    }
    return results;
  }

  async telemetry(): Promise<TelemetryDashboardResponse> {
    const res = await this.app.inject({
      method: "GET",
      url: "/api/dashboard/telemetry",
      headers: SPEC_STAFF_HEADERS,
    });
    if (res.statusCode !== 200) throw new Error(`Telemetry failed (${res.statusCode}): ${res.body}`);
    return res.json<TelemetryDashboardResponse>();
  }
}
