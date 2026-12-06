// Symulacja klientów na DZIAŁAJĄCEJ Centrali (np. instancja z scripts/tunnel.sh).
//
// Wirtualne telefony i terminale używają prawdziwego protokołu z @mtarcza/core (podpisy, 2 kody QR, gossip),
// rozmawiają z Centralą przez HTTP i na końcu rozliczają się przez POST /api/sync, więc wynik widać w Panelu Sztabu.
//
// Aktorzy:
//  - uczciwi klienci: kupują głównie w swojej dzielnicy; część ma darmową e-Receptę i realizuje ją raz;
//  - oszuści pieniężni: po każdym zakupie cofają aplikację (Rollback) i płacą tymi samymi pieniędzmi gdzie indziej;
//  - klonerzy e-Recept: realizują darmową receptę, cofają aplikację i realizują ją ponownie w innych aptekach.
// e-Recepty symulowanych pacjentów podpisuje klucz CA tej samej Centrali (ten sam, którym podpisuje je serwer).
//
// Scenariusze (--scenario): `base`, `serial` — kilku seryjnych złodziei, każdy atakuje wiele razy w kolejnych
// dzielnicach (tak działa kula śnieżna flagi FORK), albo `pessimistic` — mało ruchu uczciwych (gossip wolniej się roznosi),
// dużo oszustów i klonerów, którzy po każdym ataku przenoszą się do INNEJ dzielnicy (tam wiadomość dociera najpóźniej).
// Każdy parametr można nadpisać flagą.
//
// UWAGA — skutki dla instancji:
//  - terminale wszystkich punktów zostają aktywowane NA NOWO kluczami symulacji: fizyczne telefony kasjerów
//    trzeba potem aktywować ponownie (np. „Aktywuj wszystkie punkty demo”);
//  - do tabeli citizens trafiają fikcyjni obywatele „Symulowany …” (PESEL-hash = SHA-256("SIM-…"));
//  - przed zmianami robiona jest kopia bazy (VACUUM INTO) obok pliku bazy.
// Sprzątanie: „Reset demo” w Panelu Sztabu, potem `--cleanup` (usuwa fikcyjnych obywateli).
// Instancja z scripts/tunnel.sh działa z NODE_ENV=production, gdzie „Reset demo” zwraca 403: tam zatrzymaj
// Centralę i przywróć kopię bazy wypisaną na początku przebiegu.
//
// Uruchomienie (z katalogu repo, po npm run build):
//   npx tsx scripts/simulate-clients.ts                                  # scenariusz bazowy
//   npx tsx scripts/simulate-clients.ts --scenario pessimistic --sync-every 200 --delay-ms 10
//   npx tsx scripts/simulate-clients.ts --cleanup
//   npx tsx scripts/simulate-clients.ts --save simulation/bazy/bazowa.sqlite   # kopia bazy po symulacji + tabela symulacja_przebieg
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";
import {
  CA_PUBKEY_B64URL,
  DEMO_DISTRICTS,
  DEMO_MERCHANTS,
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
  type ClientContext,
  type ClientWalletState,
  type DemoMerchant,
  type IssueCertResponse,
  type MerchantContext,
  type MerchantDirectoryResponse,
  type SyncResponse,
  type TelemetryDashboardResponse,
  type TerminalState,
  type TrustAnchors,
} from "@mtarcza/core";
import { loadCertificateAuthority, signPrescription } from "../apps/server/src/crypto/ca.js";

const SCENARIOS = {
  base: {
    clients: 1000,
    frauds: 15,
    "tx-per-client": 4,
    "attacks-per-fraud": 3,
    "rx-patients": 150,
    "rx-cloners": 10,
    "clones-per-cloner": 2,
    "smart-frauds": false,
  },
  serial: {
    clients: 1000,
    frauds: 10,
    "tx-per-client": 4,
    "attacks-per-fraud": 25,
    "rx-patients": 150,
    "rx-cloners": 5,
    "clones-per-cloner": 10,
    "smart-frauds": true,
  },
  pessimistic: {
    clients: 1000,
    frauds: 80,
    "tx-per-client": 2,
    "attacks-per-fraud": 6,
    "rx-patients": 200,
    "rx-cloners": 40,
    "clones-per-cloner": 4,
    "smart-frauds": true,
  },
} as const;

const { values: opt } = parseArgs({
  options: {
    scenario: { type: "string", default: "base" },
    base: { type: "string", default: "http://127.0.0.1:3201" },
    token: { type: "string" },
    db: { type: "string", default: ".tunnel/public.sqlite" },
    clients: { type: "string" },
    frauds: { type: "string" },
    "tx-per-client": { type: "string" },
    "attacks-per-fraud": { type: "string" },
    "rx-patients": { type: "string" },
    "rx-cloners": { type: "string" },
    "clones-per-cloner": { type: "string" },
    "smart-frauds": { type: "boolean" },
    "step-sec": { type: "string", default: "3" },
    "sync-every": { type: "string", default: "0" },
    "delay-ms": { type: "string", default: "0" },
    seed: { type: "string", default: "2026" },
    save: { type: "string" },
    cleanup: { type: "boolean", default: false },
  },
});

if (!(opt.scenario! in SCENARIOS)) throw new Error(`Nieznany scenariusz ${opt.scenario} (base | serial | pessimistic)`);
const preset = SCENARIOS[opt.scenario as keyof typeof SCENARIOS];
const num = (k: Exclude<keyof typeof preset, "smart-frauds">) => Number(opt[k] ?? preset[k]);

const SIM_PREFIX = "Symulowany";
const BASE = opt.base!.replace(/\/$/, "");
const DB_PATH = path.resolve(opt.db!);
const N_CLIENTS = num("clients");
const N_FRAUDS = num("frauds");
const TX_PER_CLIENT = num("tx-per-client");
const ATTACKS_PER_FRAUD = num("attacks-per-fraud");
const N_RX_PATIENTS = Math.min(num("rx-patients"), N_CLIENTS);
const N_RX_CLONERS = num("rx-cloners");
const CLONES_PER_CLONER = num("clones-per-cloner");
const SMART_FRAUDS = opt["smart-frauds"] ?? preset["smart-frauds"];
const STEP_SEC = Number(opt["step-sec"]);
const SYNC_EVERY = Number(opt["sync-every"]);
const DELAY_MS = Number(opt["delay-ms"]);

const DRUGS = [
  "Insulina 100 j.m.",
  "Metformina 500 mg",
  "Salbutamol (inhalator)",
  "Lewotyroksyna 50 µg",
  "Bisoprolol 5 mg",
];

// Deterministyczny generator (mulberry32), żeby przebiegi dało się powtórzyć.
let rngState = Number(opt.seed) >>> 0;
const rand = () => {
  rngState = (rngState + 0x6d2b79f5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function readStaffToken(): string {
  if (opt.token) return opt.token;
  if (process.env.MTARCZA_STAFF_TOKEN) return process.env.MTARCZA_STAFF_TOKEN;
  const file = ".tunnel/token";
  if (existsSync(file)) return readFileSync(file, "utf8").trim();
  return "sztab-demo";
}

async function http<T>(method: string, url: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  const isBinary = body instanceof Uint8Array;
  const res = await fetch(`${BASE}${url}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { "content-type": isBinary ? "application/octet-stream" : "application/json" }),
      ...headers,
    },
    body: body === undefined ? undefined : isBinary ? new Uint8Array(body) : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} -> ${res.status} ${text}`);
  return (text ? JSON.parse(text) : undefined) as T;
}

// ---------------------------------------------------------------------------
// Sprzątanie
// ---------------------------------------------------------------------------
if (opt.cleanup) {
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA busy_timeout = 5000");
  const leases = db
    .prepare(
      `SELECT COUNT(*) AS n FROM active_leases WHERE pesel_hash IN
       (SELECT pesel_hash FROM citizens WHERE display_name LIKE '${SIM_PREFIX} %')`,
    )
    .get() as { n: number };
  if (Number(leases.n) > 0) {
    console.error(
      `W bazie są jeszcze certyfikaty symulowanych klientów (${leases.n}). Najpierw „Reset demo” w Panelu Sztabu ` +
        "(na instancji z tunelu: przywróć kopię bazy).",
    );
    process.exit(1);
  }
  const { changes } = db.prepare(`DELETE FROM citizens WHERE display_name LIKE '${SIM_PREFIX} %'`).run();
  console.log(`Usunięto ${changes} fikcyjnych obywateli z ${DB_PATH}.`);
  db.close();
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------
type Role = "honest" | "fraud" | "cloner";

interface SimPhone {
  label: string;
  role: Role;
  homeDistrict: number;
  client: ClientContext;
  wallet: ClientWalletState;
  /** Stan sprzed pierwszego zakupu / realizacji — do ataku Rollback. */
  snapshot: ClientWalletState | null;
  actionsLeft: number;
  lastMerchant: DemoMerchant | null;
  /** Wyniki kolejnych ataków (true = przeszedł offline) — do liczenia „ile ataków do pierwszej blokady”. */
  attacks: boolean[];
}

interface SimTerminal {
  meta: DemoMerchant;
  ctx: MerchantContext;
  state: TerminalState;
  unsynced: Array<{ receipt: string; txHashHex: string; rejected: boolean }>;
}

const staffHeaders = { authorization: `Bearer ${readStaffToken()}` };
let clockSec = Math.floor(Date.now() / 1000);
let trust: TrustAnchors;

const stats = {
  accepted: 0,
  acceptedGrosze: 0,
  rejected: new Map<string, number>(),
  clientRefused: new Map<string, number>(),
  fraudAttempts: 0,
  fraudBlockedOffline: 0,
  fraudPassedOffline: 0,
  fraudPassedGrosze: 0,
  rxHonest: 0,
  cloneAttempts: 0,
  cloneBlockedOffline: 0,
  clonePassedOffline: 0,
  syncs: 0,
  forksFromSync: 0,
  rxClonesFromSync: 0,
  invalidFromSync: 0,
};
const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);

const categoryFor = (m: DemoMerchant) =>
  m.merchantType === "PHARMACY"
    ? ProductCategory.CATEGORY_MEDICINE
    : m.merchantType === "WATER_POINT"
      ? ProductCategory.CATEGORY_WATER
      : ProductCategory.CATEGORY_FOOD;

const rollback = (p: SimPhone) => {
  p.wallet = { ...structuredClone(p.snapshot!), carriedGossipB64Url: null, pendingTx: null };
};

// ---------------------------------------------------------------------------
// Przygotowanie: kopia bazy, fikcyjni obywatele, aktywacja terminali, certyfikaty i e-Recepty
// ---------------------------------------------------------------------------
async function prepare(): Promise<{ phones: SimPhone[]; terminals: Map<number, SimTerminal> }> {
  await http("GET", "/api/health");
  if (!existsSync(DB_PATH)) throw new Error(`Brak pliku bazy ${DB_PATH} (ustaw --db)`);

  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA busy_timeout = 5000");
  const backup = `${DB_PATH}.przed-symulacja-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  db.exec(`VACUUM INTO '${backup.replace(/'/g, "''")}'`);
  console.log(`Kopia bazy: ${backup}`);
  const ca = await loadCertificateAuthority(db); // klucz CA tej instancji (tabela system_keys)

  const insert = db.prepare(
    "INSERT OR IGNORE INTO citizens (pesel_hash, display_name, bank_account_id, tier) VALUES (?, ?, ?, 1)",
  );
  const groups: Array<{ role: Role; count: number; word: string; key: string; pad: number }> = [
    { role: "honest", count: N_CLIENTS, word: "klient", key: "KLIENT", pad: 4 },
    { role: "fraud", count: N_FRAUDS, word: "oszust", key: "OSZUST", pad: 3 },
    { role: "cloner", count: N_RX_CLONERS, word: "kloner recept", key: "KLONER", pad: 3 },
  ];
  const specs: Array<{ label: string; role: Role; peselHash: string; withRx: boolean }> = [];
  for (const g of groups) {
    for (let n = 1; n <= g.count; n++) {
      const label = `${g.word} ${String(n).padStart(g.pad, "0")}`;
      const peselHash = createHash("sha256").update(`SIM-${g.key}-${n}`).digest("hex");
      insert.run(peselHash, `${SIM_PREFIX} ${label}`, `PL-SIM-${g.key}-${n}`);
      const withRx = g.role === "cloner" || (g.role === "honest" && n <= N_RX_PATIENTS);
      specs.push({ label, role: g.role, peselHash, withRx });
    }
  }
  db.close();
  console.log(
    `Fikcyjni obywatele: ${N_CLIENTS} klientów (${N_RX_PATIENTS} z e-Receptą), ${N_FRAUDS} oszustów, ${N_RX_CLONERS} klonerów recept.`,
  );

  // Terminale: kod aktywacyjny ze sztabu + nowy klucz (podmienia klucz fizycznego telefonu!).
  const terminals = new Map<number, SimTerminal>();
  for (const meta of DEMO_MERCHANTS) {
    const { activationCode } = await http<{ activationCode: string }>(
      "POST",
      `/api/admin/merchants/${meta.merchantId}/activation-code`,
      undefined,
      staffHeaders,
    );
    const kp = await generateDeviceKeyPair(false);
    await http("POST", "/api/merchants/enroll", {
      merchantId: meta.merchantId,
      activationCode,
      pubkeyB64Url: toBase64Url(await exportRawPubKey(kp.publicKey)),
    });
    terminals.set(meta.merchantId, {
      meta,
      ctx: { merchantId: meta.merchantId, districtId: meta.districtId, privateKey: kp.privateKey },
      state: createTerminalState(meta.merchantId, meta.districtId),
      unsynced: [],
    });
  }
  const dir = await http<MerchantDirectoryResponse>("GET", "/api/merchants/directory");
  trust = await buildTrustAnchors(CA_PUBKEY_B64URL, dir.merchants);
  console.log(`Aktywowano ${terminals.size} terminali symulacji.`);

  // Certyfikaty (online, przed blackoutem) + darmowe e-Recepty dla pacjentów i klonerów.
  const phones: SimPhone[] = [];
  let rxSeq = 0;
  for (const s of specs) {
    const kp = await generateDeviceKeyPair(false);
    const client: ClientContext = { privateKey: kp.privateKey, publicKeyRaw: await exportRawPubKey(kp.publicKey) };
    let issued: IssueCertResponse;
    try {
      issued = await http<IssueCertResponse>("POST", "/api/certificates/issue", {
        peselHash: s.peselHash,
        clientPubkeyB64Url: toBase64Url(client.publicKeyRaw),
        tier: 1,
      });
    } catch (e) {
      console.warn(`  pomijam ${s.label}: ${(e as Error).message}`);
      continue;
    }
    if (s.withRx) {
      rxSeq++;
      const rx = await signPrescription(
        ca,
        {
          prescriptionId: `RX-SIM-2026-${String(rxSeq).padStart(4, "0")}`,
          saltB64Url: randomBytes(16).toString("base64url"),
          drugLabel: pick(DRUGS),
          priceGrosze: 0,
        },
        clockSec,
      );
      issued = { ...issued, prescriptionsB64Url: [...issued.prescriptionsB64Url, rx] };
    }
    const w = await createClientWalletState(`sim-${s.label}`, issued, client, trust);
    if (!w.ok) throw new Error(`createClientWalletState: ${w.error}`);
    phones.push({
      label: s.label,
      role: s.role,
      homeDistrict: pick(DEMO_DISTRICTS).districtId,
      client,
      wallet: w.value,
      snapshot: s.role === "honest" ? null : structuredClone(w.value),
      actionsLeft: s.role === "honest" ? TX_PER_CLIENT : s.role === "fraud" ? ATTACKS_PER_FRAUD : CLONES_PER_CLONER + 1,
      lastMerchant: null,
      attacks: [],
    });
  }
  console.log(`Wydano ${phones.length} certyfikatów i ${rxSeq} e-Recept.`);
  return { phones, terminals };
}

// ---------------------------------------------------------------------------
// Jedna wymiana dwóch kodów QR (offline)
// ---------------------------------------------------------------------------
async function transact(
  phone: SimPhone,
  term: SimTerminal,
  amountGrosze: number,
  prescriptionId?: string,
): Promise<"ok" | string> {
  clockSec += STEP_SEC;
  const category = prescriptionId ? ProductCategory.CATEGORY_PRESCRIPTION : categoryFor(term.meta);
  const req = await merchantCreateRequest(term.ctx, term.state, { amountGrosze, category }, clockSec, clockSec * 1000);
  term.state = req.nextState;

  const prompt = await clientParseRequest(phone.wallet, req.qrText, trust, clockSec);
  if (!prompt.ok) {
    bump(stats.clientRefused, prompt.error);
    return prompt.error;
  }
  const signed = await clientProcessRequestAndSign(
    phone.wallet,
    prompt.value,
    phone.client,
    { prescriptionId },
    clockSec * 1000,
  );
  phone.wallet = signed.nextWallet;

  const commit = await merchantVerifyAndCommit(term.ctx, term.state, signed.qrText, trust, clockSec, clockSec * 1000);
  term.state = commit.nextState;
  if (commit.logEntry) {
    term.unsynced.push({
      receipt: commit.logEntry.receiptEnvelopeB64Url,
      txHashHex: commit.logEntry.txHashHex,
      rejected: commit.logEntry.status !== "ACCEPTED",
    });
  }
  phone.lastMerchant = term.meta;
  if (commit.ok) {
    stats.accepted++;
    stats.acceptedGrosze += amountGrosze;
    return "ok";
  }
  bump(stats.rejected, commit.error);
  phone.wallet = clientCancelPending(phone.wallet); // klient wycofuje odrzuconą transakcję
  return commit.error;
}

async function syncAll(terminals: Map<number, SimTerminal>): Promise<void> {
  for (const term of terminals.values()) {
    if (term.unsynced.length === 0 && Object.keys(term.state.flowCounts).length === 0) continue;
    const batch = term.unsynced;
    const bytes = await buildSyncUpload(
      term.ctx,
      batch.map((e) => e.receipt),
      flowCountsToEdges(term.state.flowCounts),
      batch.filter((e) => e.rejected).map((e) => e.txHashHex),
    );
    const res = await http<SyncResponse>("POST", "/api/sync", bytes);
    term.unsynced = [];
    term.state = { ...term.state, flowCounts: {} };
    stats.syncs++;
    stats.forksFromSync += res.newForksDetected;
    stats.rxClonesFromSync += res.newRxClonesDetected;
    stats.invalidFromSync += res.invalidRejected;
  }
}

// ---------------------------------------------------------------------------
// Przebieg blackoutu
// ---------------------------------------------------------------------------
async function run(): Promise<void> {
  console.log(`Centrala: ${BASE} · scenariusz: ${opt.scenario}${SMART_FRAUDS ? " (oszuści zmieniają dzielnicę)" : ""}`);
  const { phones, terminals } = await prepare();
  const merchants = [...terminals.values()];
  const pharmacies = merchants.filter((m) => m.meta.merchantType === "PHARMACY");
  const startSec = clockSec;
  let txCount = 0;

  /** Następny punkt atakującego: inny niż ostatni; sprytny oszust idzie do innej dzielnicy. */
  const nextTarget = (p: SimPhone, pool: SimTerminal[]) => {
    const last = p.lastMerchant;
    const candidates = pool.filter(
      (m) => !last || (SMART_FRAUDS ? m.meta.districtId !== last.districtId : m.meta.merchantId !== last.merchantId),
    );
    return pick(candidates.length > 0 ? candidates : pool);
  };

  console.log("Blackout: wszyscy offline, płatności przez kody QR…");
  for (;;) {
    const active = phones.filter((p) => p.actionsLeft > 0);
    if (active.length === 0) break;
    const phone = pick(active);
    phone.actionsLeft--;

    if (phone.role === "fraud") {
      // Pierwszy zakup uczciwy, potem Rollback i te same 80 zł w innym punkcie.
      const isAttack = phone.lastMerchant !== null;
      if (isAttack) rollback(phone);
      const r = await transact(phone, nextTarget(phone, merchants), phone.wallet.maxTxGrosze);
      if (isAttack) {
        stats.fraudAttempts++;
        phone.attacks.push(r === "ok");
        if (r === "ok") {
          stats.fraudPassedOffline++;
          stats.fraudPassedGrosze += phone.snapshot!.maxTxGrosze;
        } else stats.fraudBlockedOffline++;
      }
    } else if (phone.role === "cloner") {
      // Pierwsza realizacja uczciwa, potem Rollback i ta sama recepta w innej aptece.
      const isClone = phone.lastMerchant !== null;
      if (isClone) rollback(phone);
      const rx = phone.wallet.prescriptions.find((p) => !p.dispensed);
      if (!rx) continue;
      const r = await transact(phone, nextTarget(phone, pharmacies), 0, rx.prescriptionId);
      if (isClone) {
        stats.cloneAttempts++;
        phone.attacks.push(r === "ok");
        if (r === "ok") stats.clonePassedOffline++;
        else stats.cloneBlockedOffline++;
      }
    } else {
      const rx = phone.wallet.prescriptions.find((p) => !p.dispensed);
      if (rx && rand() < 0.5) {
        // Pacjent realizuje e-Receptę raz, w aptece w swojej dzielnicy.
        const pharmacy = pick(pharmacies.filter((m) => m.meta.districtId === phone.homeDistrict));
        if ((await transact(phone, pharmacy, 0, rx.prescriptionId)) === "ok") stats.rxHonest++;
      } else {
        // Zakupy głównie w swojej dzielnicy, czasem w innej (stąd przepływy między dzielnicami).
        const pool = rand() < 0.75 ? merchants.filter((m) => m.meta.districtId === phone.homeDistrict) : merchants;
        const remaining = phone.wallet.maxTotalGrosze - phone.wallet.cumulativeSpentGrosze;
        const amount = Math.min(phone.wallet.maxTxGrosze, remaining, (5 + Math.floor(rand() * 41)) * 100);
        if (amount <= 0) {
          phone.actionsLeft = 0;
          continue;
        }
        await transact(phone, pick(pool), amount);
      }
    }

    txCount++;
    if (txCount % 500 === 0) console.log(`  ${txCount} transakcji`);
    if (SYNC_EVERY > 0 && txCount % SYNC_EVERY === 0) await syncAll(terminals);
    if (DELAY_MS > 0) await sleep(DELAY_MS);
  }

  console.log("Powrót sieci: terminale rozliczają się z Centralą…");
  await syncAll(terminals);

  const tel = await http<TelemetryDashboardResponse>("GET", "/api/dashboard/telemetry", undefined, staffHeaders);
  const zl = (g: number) => `${(g / 100).toFixed(2)} zł`;
  const simForks = tel.detectedForks.filter((f) => f.displayName.startsWith(SIM_PREFIX));
  const caughtFrauds = new Set(simForks.filter((f) => f.displayName.includes("oszust")).map((f) => f.displayName));

  console.log("\n=== Wynik symulacji ===");
  console.log(`Czas symulowany: ${Math.round((clockSec - startSec) / 60)} min, transakcji: ${txCount}`);
  console.log(
    `Przyjęte offline: ${stats.accepted} (${zl(stats.acceptedGrosze)}), e-Recepty uczciwych pacjentów: ${stats.rxHonest}`,
  );
  console.log(`Odrzucone przez terminal: ${JSON.stringify(Object.fromEntries(stats.rejected))}`);
  console.log(`Odmowa po stronie klienta: ${JSON.stringify(Object.fromEntries(stats.clientRefused))}`);
  console.log(
    `Podwójne wydania: ${stats.fraudAttempts} prób, ${stats.fraudBlockedOffline} zablokowanych offline, ` +
      `${stats.fraudPassedOffline} przeszło offline (${zl(stats.fraudPassedGrosze)} do windykacji)`,
  );
  for (const line of attackerSummary(phones)) console.log(line);
  console.log(
    `Klony e-Recept: ${stats.cloneAttempts} prób, ${stats.cloneBlockedOffline} zablokowanych offline (RX_ALREADY_DISPENSED), ` +
      `${stats.clonePassedOffline} leków wydanych drugi raz`,
  );
  console.log(
    `Centrala: ${stats.syncs} synchronizacji, nowe forki: ${stats.forksFromSync}, nowe klony e-Recept: ${stats.rxClonesFromSync}, ` +
      `odrzucone paragony: ${stats.invalidFromSync}`,
  );
  console.log(
    `Panel Sztabu: ${tel.detectedForks.length} alertów podwójnego wydania, ${tel.rxClones.length} klonów e-Recept; ` +
      `złapani oszuści: ${caughtFrauds.size}/${N_FRAUDS}, wykryte sklonowane recepty: ${tel.rxClones.length}/${N_RX_CLONERS}`,
  );
  console.log(
    `Przepływy dzielnic: ${tel.districtFlows.length} par, łącznie ${tel.districtFlows.reduce((s, f) => s + f.crossingCount, 0)} przejść`,
  );
  if (opt.save) saveRun(path.resolve(opt.save), tel, phones);
  console.log("\nPamiętaj: terminale fizycznych telefonów trzeba aktywować ponownie.");
  console.log(
    "Sprzątanie: „Reset demo”, potem --cleanup; na instancji z tunelu (produkcja, reset = 403) przywróć kopię bazy z początku przebiegu.",
  );
}

/** Ile ataków przechodzi, zanim pierwszy terminal zablokuje atakującego (kula śnieżna flagi FORK). */
function attackerStats(phones: SimPhone[], role: Role) {
  const attackers = phones.filter((p) => p.role === role && p.attacks.length > 0);
  const firstBlock = attackers.map((p) => p.attacks.indexOf(false));
  const passedBefore = attackers.map((p, i) => (firstBlock[i]! >= 0 ? firstBlock[i]! : p.attacks.length));
  const after = attackers.map((p, i) => (firstBlock[i]! >= 0 ? p.attacks.slice(firstBlock[i]!) : []));
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  return {
    atakujacy: attackers.length,
    zablokowaniOfflineChociazRaz: firstBlock.filter((i) => i >= 0).length,
    srednioUdanychAtakowPrzedPierwszaBlokada: Number(
      (attackers.length ? sum(passedBefore) / attackers.length : 0).toFixed(1),
    ),
    poPierwszejBlokadzieZablokowano: sum(after.map((a) => a.filter((x) => !x).length)),
    poPierwszejBlokadziePrzeszlo: sum(after.map((a) => a.filter(Boolean).length)),
  };
}

function attackerSummary(phones: SimPhone[]): string[] {
  const out: string[] = [];
  for (const [role, name] of [
    ["fraud", "Oszuści"],
    ["cloner", "Klonerzy recept"],
  ] as const) {
    const s = attackerStats(phones, role);
    if (s.atakujacy === 0) continue;
    out.push(
      `  ${name}: zablokowani offline co najmniej raz ${s.zablokowaniOfflineChociazRaz}/${s.atakujacy}; ` +
        `średnio ${s.srednioUdanychAtakowPrzedPierwszaBlokada} udanych ataków przed pierwszą blokadą; ` +
        `po pierwszej blokadzie: ${s.poPierwszejBlokadzieZablokowano} zablokowanych, ${s.poPierwszejBlokadziePrzeszlo} przeszło`,
    );
  }
  return out;
}

/**
 * Zapis przebiegu: spójna kopia bazy Centrali po symulacji (VACUUM INTO) z dopisaną tabelą `symulacja_przebieg`
 * (parametry i wyniki). Plik można później podstawić jako bazę Centrali (MTARCZA_DB), żeby pokazać ten stan.
 */
function saveRun(file: string, tel: TelemetryDashboardResponse, phones: SimPhone[]): void {
  mkdirSync(path.dirname(file), { recursive: true });
  for (const suffix of ["", "-wal", "-shm"]) rmSync(file + suffix, { force: true });
  const live = new DatabaseSync(DB_PATH);
  live.exec("PRAGMA busy_timeout = 5000");
  live.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  live.close();

  const params = {
    scenariusz: opt.scenario,
    klienci: N_CLIENTS,
    pacjenci_z_e_recepta: N_RX_PATIENTS,
    oszusci: N_FRAUDS,
    ataki_na_oszusta: ATTACKS_PER_FRAUD,
    klonerzy_recept: N_RX_CLONERS,
    klony_na_klonera: CLONES_PER_CLONER,
    transakcje_na_klienta: TX_PER_CLIENT,
    sprytni_oszusci: SMART_FRAUDS,
    krok_s: STEP_SEC,
    seed: Number(opt.seed),
  };
  const results = {
    ...stats,
    rejected: Object.fromEntries(stats.rejected),
    clientRefused: Object.fromEntries(stats.clientRefused),
    seryjnosc: { oszusci: attackerStats(phones, "fraud"), klonerzy: attackerStats(phones, "cloner") },
    panel: {
      alertyPodwojnegoWydania: tel.detectedForks.length,
      klonyERecept: tel.rxClones.length,
      przeplywyDzielnic: tel.districtFlows,
      rozliczeniaSklepow: tel.settlements,
    },
  };
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE IF NOT EXISTS symulacja_przebieg (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    zapisano TEXT NOT NULL,
    scenariusz TEXT NOT NULL,
    parametry_json TEXT NOT NULL,
    wyniki_json TEXT NOT NULL
  )`);
  db.prepare(
    "INSERT INTO symulacja_przebieg (zapisano, scenariusz, parametry_json, wyniki_json) VALUES (?, ?, ?, ?)",
  ).run(new Date().toISOString(), opt.scenario!, JSON.stringify(params), JSON.stringify(results));
  db.close();
  console.log(`Zapisano przebieg: ${file} (baza Centrali + tabela symulacja_przebieg)`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
