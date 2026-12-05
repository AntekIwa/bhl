// Spec-Conformance Suite: Symulacje wieloagentowe (uczciwe i adwersarialne).
// Testuje zarówno przypadek, gdy „oszust NIE oszukuje” (zero false positives),
// jak i pełen wachlarz ataków (rollback w tym samym sklepie, cross-shop z kurierem i bez,
// podbijanie tx_seq z zamrożonym cumulative_spent, klon e-Recepty 0 PLN, granica hop=4 vs 5, powódź Gossipu).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ErrorCode,
  FLAG_FORK_DETECTED,
  ProductCategory,
  envelopeFromB64Url,
  openPaymentReceipt,
  type ClientWalletState,
} from "@mtarcza/core";
import { VirtualPhone, VirtualWorld } from "./helpers/world.js";

let world: VirtualWorld;

beforeEach(async () => {
  world = await VirtualWorld.create();
});

afterEach(async () => {
  await world.close();
});

describe("Symulacje zachowania aktorów (oszust nie oszukuje vs oszust oszukuje)", () => {
  it("SCENARIUSZ A (Oszust NIE oszukuje + uczciwi obywatele): 0 fałszywych alarmów, pełna zgodność sald i telemetrii", async () => {
    const senior = await VirtualPhone.create("senior");
    const honest = await VirtualPhone.create("honest");
    const reformedFraud = await VirtualPhone.create("fraud"); // Profil „Oszust”, ale zachowuje się w 100% uczciwie!

    await world.issue(senior);
    await world.issue(honest);
    await world.issue(reformedFraud);

    // 1. Oszust kupuje uczciwie aż do pełnego limitu 300 PLN w 4 różnych sklepach (2 dzielnice)
    expect((await world.transact(reformedFraud, 2, 8000, ProductCategory.CATEGORY_FOOD)).commit.ok).toBe(true); // 80
    expect((await world.transact(reformedFraud, 3, 8000, ProductCategory.CATEGORY_FOOD)).commit.ok).toBe(true); // 160
    expect((await world.transact(reformedFraud, 5, 8000, ProductCategory.CATEGORY_WATER)).commit.ok).toBe(true); // 240 (1->2)
    expect((await world.transact(reformedFraud, 6, 6000, ProductCategory.CATEGORY_WATER)).commit.ok).toBe(true); // 300

    // 2. Senior realizuje 1 darmową e-Receptę i kupuje wodę
    const rxId = senior.requireWallet().prescriptions[0]!.prescriptionId;
    const rxTx = await world.transact(senior, 1, 0, ProductCategory.CATEGORY_PRESCRIPTION, { prescriptionId: rxId });
    expect(rxTx.commit.ok).toBe(true);
    if (rxTx.commit.ok) expect(rxTx.commit.drugLabel).toBe("Insulina 100 j.m.");
    expect((await world.transact(senior, 6, 2000, ProductCategory.CATEGORY_WATER)).commit.ok).toBe(true); // 1->2

    // 3. Uczciwy klient krąży między obiema dzielnicami i raz anuluje niedokończoną płatność
    expect((await world.transact(honest, 1, 3500, ProductCategory.CATEGORY_MEDICINE)).commit.ok).toBe(true);
    expect((await world.transact(honest, 4, 2500, ProductCategory.CATEGORY_MEDICINE)).commit.ok).toBe(true); // 1->2
    expect((await world.transact(honest, 2, 1500, ProductCategory.CATEGORY_FOOD)).commit.ok).toBe(true); // 2->1

    await world.syncAllTerminals();
    const t = await world.telemetry();

    // ZERO fałszywych alarmów!
    expect(t.detectedForks).toHaveLength(0);
    expect(t.rxClones).toHaveLength(0);

    // Dokładna suma rozliczeń = 30000 + 2000 + 3500 + 2500 + 1500 = 39500 gr (395 PLN)
    const grandTotal = t.settlements.reduce((acc, s) => acc + s.totalGrosze, 0);
    expect(grandTotal).toBe(39_500);
    expect(t.settlements.every((s) => s.fundGuaranteedGrosze === 0 && s.rejectedTxCount === 0)).toBe(true);

    // Dokładne przepływy 1-skokowe: Mokotów -> Wola (3 przejścia), Wola -> Mokotów (1 przejście)
    expect(t.districtFlows).toEqual(
      expect.arrayContaining([
        { fromDistrict: "Mokotów", toDistrict: "Wola", crossingCount: 3 },
        { fromDistrict: "Wola", toDistrict: "Mokotów", crossingCount: 1 },
      ]),
    );
  });

  it("SCENARIUSZ B (Rollback w tym samym sklepie): natychmiastowe FORK_DETECTED offline i podniesienie flagi FORK", async () => {
    const fraud = await VirtualPhone.create("fraud");
    await world.issue(fraud);
    fraud.takeSnapshot();

    const first = await world.transact(fraud, 2, 8000, ProductCategory.CATEGORY_FOOD);
    expect(first.commit.ok).toBe(true);

    fraud.rollback();
    const second = await world.transact(fraud, 2, 8000, ProductCategory.CATEGORY_FOOD);
    expect(second.commit.ok).toBe(false);
    if (!second.commit.ok) {
      expect(second.commit.error).toBe(ErrorCode.FORK_DETECTED);
      expect(second.commit.logEntry?.status).toBe("FORK_REJECTED");
    }

    const klos = await world.terminal(2);
    const rec = klos.state.crdt.wallets.find((w) => w.walletIdShortHex === fraud.requireWallet().walletIdShortHex);
    expect((rec!.flags & FLAG_FORK_DETECTED) !== 0).toBe(true);

    await world.syncAllTerminals();
    const t = await world.telemetry();
    expect(t.detectedForks).toHaveLength(1);
    expect(t.settlements.find((s) => s.merchantId === 2)).toMatchObject({
      txCount: 1,
      totalGrosze: 8000,
      rejectedTxCount: 1,
    });
  });

  it("SCENARIUSZ C (CUJ 3 — Rollback między sklepami Z uczciwym kurierem): zablokowany offline w Sklepie B", async () => {
    const fraud = await VirtualPhone.create("fraud");
    const courier = await VirtualPhone.create("honest");
    await world.issue(fraud);
    await world.issue(courier);
    fraud.takeSnapshot();

    // Oszust wydaje 80 PLN w Kłosie
    expect((await world.transact(fraud, 2, 8000, ProductCategory.CATEGORY_FOOD)).commit.ok).toBe(true);

    // Kurier robi zakupy w Kłosie -> Piekarni Róg (przenosi Gossip)
    expect((await world.transact(courier, 2, 1000, ProductCategory.CATEGORY_WATER)).commit.ok).toBe(true);
    expect((await world.transact(courier, 3, 1200, ProductCategory.CATEGORY_FOOD)).commit.ok).toBe(true);

    // Oszust cofa stan i próbuje w Piekarni Róg -> blokada offline!
    fraud.rollback();
    const blocked = await world.transact(fraud, 3, 8000, ProductCategory.CATEGORY_FOOD);
    expect(blocked.commit.ok).toBe(false);
    if (!blocked.commit.ok) {
      expect(blocked.commit.error).toBe(ErrorCode.FORK_DETECTED);
    }

    await world.syncAllTerminals();
    const t = await world.telemetry();
    expect(t.detectedForks).toHaveLength(1);
    expect(t.detectedForks[0]).toMatchObject({
      displayName: "Oszust",
      bankAccountId: fraud.citizen.bankAccountId,
      merchantA: "Sklep Spożywczy Kłos",
      merchantB: "Piekarnia Róg",
    });
    // Piekarnia Róg NIE dostaje wypłaty za odrzucony paragon (dostaje tylko 12 PLN za kuriera)
    expect(t.settlements.find((s) => s.merchantId === 3)).toMatchObject({
      txCount: 1,
      totalGrosze: 1200,
      rejectedTxCount: 1,
    });
  });

  it("SCENARIUSZ D (CUJ 4 — Rollback między sklepami BEZ kuriera): oba sklepy wypłacone, Centrala ma kryptograficzny dowód 2 paragonów", async () => {
    const fraud = await VirtualPhone.create("fraud");
    await world.issue(fraud);
    fraud.takeSnapshot();

    expect((await world.transact(fraud, 2, 8000, ProductCategory.CATEGORY_FOOD)).commit.ok).toBe(true);
    fraud.rollback();
    expect((await world.transact(fraud, 6, 8000, ProductCategory.CATEGORY_WATER)).commit.ok).toBe(true);

    await world.syncAllTerminals();
    const t = await world.telemetry();

    expect(t.detectedForks).toHaveLength(1);
    const fork = t.detectedForks[0]!;
    expect(fork.bankAccountId).toBe(fraud.citizen.bankAccountId);

    // Weryfikacja kryptograficzna obu załączonych paragonów dowodowych (niezależnie przez @mtarcza/core)
    const openedA = await openPaymentReceipt(envelopeFromB64Url(fork.receiptAB64Url), world.trust);
    const openedB = await openPaymentReceipt(envelopeFromB64Url(fork.receiptBB64Url), world.trust);
    expect(openedA.ok && openedB.ok).toBe(true);
    if (openedA.ok && openedB.ok) {
      expect(openedA.value.walletId).toBe(openedB.value.walletId);
      expect(openedA.value.txSeq).toBe(openedB.value.txSeq);
      expect(openedA.value.txHashHex).not.toBe(openedB.value.txHashHex);
    }

    // Oba sklepy dostają gwarancję wypłaty
    expect(t.settlements.find((s) => s.merchantId === 2)).toMatchObject({ txCount: 1, totalGrosze: 8000 });
    expect(t.settlements.find((s) => s.merchantId === 6)).toMatchObject({ txCount: 1, totalGrosze: 8000 });
  });

  it("SCENARIUSZ E (Sprytny oszust — podbija tx_seq 1->2->3->4, ale zamraża cumulative_spent=8000): wykryty offline (z Gossipem) ORAZ w Centrali (bez Gossipu!)", async () => {
    // Podprzypadek E1: Z kurierem Gossip (offline) -> terminal musi wykryć cumulative < known_spent + amount!
    const sneakyOnline = await VirtualPhone.create("test01");
    const courier = await VirtualPhone.create("honest");
    await world.issue(sneakyOnline);
    await world.issue(courier);

    // Zakup 1 w Kłosie: tx_seq=1, cumulative_spent=8000
    expect((await world.transact(sneakyOnline, 2, 8000, ProductCategory.CATEGORY_FOOD)).commit.ok).toBe(true);

    // Kurier przenosi Gossip z Kłosa do Piekarni Róg
    await world.transact(courier, 2, 500);
    await world.transact(courier, 3, 500);

    // Oszust manipuluje lokalnym stanem: zachowuje txSeq=1 (więc następny będzie txSeq=2 > 1!),
    // ale cofa cumulativeSpentGrosze na 0 (więc zadeklaruje cumulative=8000 zamiast 16000!)
    const manipulated: ClientWalletState = {
      ...sneakyOnline.requireWallet(),
      cumulativeSpentGrosze: 0,
      carriedGossipB64Url: null,
      pendingTx: null,
    };
    sneakyOnline.wallet = manipulated;

    const blockedOffline = await world.transact(sneakyOnline, 3, 8000, ProductCategory.CATEGORY_FOOD);
    expect(blockedOffline.commit.ok).toBe(false);
    if (!blockedOffline.commit.ok) {
      expect(blockedOffline.commit.error).toBe(ErrorCode.FORK_DETECTED);
    }

    // Podprzypadek E2: BEZ kuriera (odizolowane sklepy) — oszust wydaje 4 x 80 PLN = 320 PLN (> limit 300 PLN!)
    // z monotonicznymi tx_seq = 1, 2, 3, 4 i zmanipulowanym cumulative_spent = 8000 w każdym sklepie!
    const sneakyDisconnected = await VirtualPhone.create("test02");
    await world.issue(sneakyDisconnected);

    const shops = [1, 4, 5, 6] as const; // 4 odizolowane sklepy (bez kuriera między nimi)
    for (const shopId of shops) {
      // Przed każdym sklepem oszust zeruje cumulativeSpentGrosze (ale zostawia rosnące txSeq!)
      sneakyDisconnected.wallet = {
        ...sneakyDisconnected.requireWallet(),
        cumulativeSpentGrosze: 0,
        carriedGossipB64Url: null,
        pendingTx: null,
      };
      const tx = await world.transact(sneakyDisconnected, shopId, 8000, ProductCategory.CATEGORY_WATER);
      expect(tx.commit.ok).toBe(true); // offline bez gossipu każdy odizolowany sklep przyjmuje
    }

    // Po powrocie sieci Centrala MUSI wykryć manipulację cumulative_spent / przekroczenie limitu portfela!
    await world.syncAllTerminals();
    const t = await world.telemetry();
    const sneakyForks = t.detectedForks.filter((f) => f.walletId === sneakyDisconnected.requireWallet().walletId);
    expect(
      sneakyForks.length,
      "Centrala (POST /api/sync) przegapiła oszusta, który inkrementował tx_seq (1->2->3->4), ale zamroził cumulative_spent_grosze=8000 i wydał 320 PLN > 300 PLN!",
    ).toBeGreaterThan(0);
  });

  it("SCENARIUSZ F (CUJ 2 — Klon darmowej e-Recepty 0 PLN): zablokowany offline przez Gossip i wykryty w Centrali bez kuriera", async () => {
    // Podprzypadek F1: Z kurierem między aptekami
    const senior = await VirtualPhone.create("senior");
    const courier = await VirtualPhone.create("honest");
    await world.issue(senior);
    await world.issue(courier);
    const rxId = senior.requireWallet().prescriptions[0]!.prescriptionId;
    senior.takeSnapshot();

    expect((await world.transact(senior, 1, 0, ProductCategory.CATEGORY_PRESCRIPTION, { prescriptionId: rxId })).commit.ok).toBe(true);
    await world.transact(courier, 1, 1000, ProductCategory.CATEGORY_MEDICINE);
    await world.transact(courier, 4, 1000, ProductCategory.CATEGORY_MEDICINE);

    senior.rollback();
    const blockedRx = await world.transact(senior, 4, 0, ProductCategory.CATEGORY_PRESCRIPTION, { prescriptionId: rxId });
    expect(blockedRx.commit.ok).toBe(false);
    if (!blockedRx.commit.ok) {
      expect(blockedRx.commit.error).toBe(ErrorCode.RX_ALREADY_DISPENSED);
    }

    await world.syncAllTerminals();
    const t = await world.telemetry();
    expect(t.rxClones).toHaveLength(1);
    expect(t.rxClones[0]).toMatchObject({
      merchantA: "Apteka Centrum",
      merchantB: "Apteka Wola",
    });
  });

  it("SCENARIUSZ G (Łańcuch wieloskokowy Gossipu: granica hop=4 blokuje, hop=5 jest odcinany zgodnie ze specyfikacją)", async () => {
    const fraud = await VirtualPhone.create("fraud");
    await world.issue(fraud);
    fraud.takeSnapshot();

    // Oszust wydaje w punkcie #1 (hop = 0 u źródła)
    expect((await world.transact(fraud, 1, 8000, ProductCategory.CATEGORY_MEDICINE)).commit.ok).toBe(true);

    // 5 kolejnych kurierów przenosi stan wzdłuż łańcucha: 1 -> 2 (hop=1) -> 3 (hop=2) -> 4 (hop=3) -> 5 (hop=4) -> 6 (hop=5 ODRZUCONY!)
    const hops: Array<[number, number, "test01" | "test02" | "test03" | "test04" | "test05"]> = [
      [1, 2, "test01"],
      [2, 3, "test02"],
      [3, 4, "test03"],
      [4, 5, "test04"],
      [5, 6, "test05"],
    ];
    for (const [fromId, toId, profile] of hops) {
      const c = await VirtualPhone.create(profile);
      await world.issue(c);
      expect((await world.transact(c, fromId, 500, ProductCategory.CATEGORY_WATER)).commit.ok).toBe(true);
      expect((await world.transact(c, toId, 500, ProductCategory.CATEGORY_WATER)).commit.ok).toBe(true);
    }

    const fraudShort = fraud.requireWallet().walletIdShortHex;
    // Punkt #5 (4 skoki od źródła) MUSI mieć wpis oszusta z hopCount === 4 i zablokować Rollback!
    const m5 = await world.terminal(5);
    expect(m5.state.crdt.wallets.find((w) => w.walletIdShortHex === fraudShort)?.hopCount).toBe(4);

    fraud.rollback();
    const blockedAtHop4 = await world.transact(fraud, 5, 8000, ProductCategory.CATEGORY_FOOD);
    expect(blockedAtHop4.commit.ok).toBe(false);
    if (!blockedAtHop4.commit.ok) expect(blockedAtHop4.commit.error).toBe(ErrorCode.FORK_DETECTED);

    // Punkt #6 (5 skoków od źródła) NIE może otrzymać rekordu (odcięty przez LOCAL_MAX_HOPS = 4)
    const m6 = await world.terminal(6);
    expect(m6.state.crdt.wallets.find((w) => w.walletIdShortHex === fraudShort)).toBeUndefined();
  });

  it("SCENARIUSZ H (Powódź Gossipu — obrona przed zagłodzeniem priorytetów FORK i e-Recept przy limicie 400 B)", async () => {
    const fraud = await VirtualPhone.create("fraud");
    const senior = await VirtualPhone.create("senior");
    await world.issue(fraud);
    await world.issue(senior);
    fraud.takeSnapshot();

    // 1. Oszust wywołuje FORK w Aptece Centrum (stary timestamp!)
    await world.transact(fraud, 1, 8000, ProductCategory.CATEGORY_MEDICINE);
    fraud.rollback();
    const selfFork = await world.transact(fraud, 1, 8000, ProductCategory.CATEGORY_MEDICINE);
    expect(selfFork.commit.ok).toBe(false);

    // 2. Senior realizuje e-Receptę (również przed powodzią!)
    const rxId = senior.requireWallet().prescriptions[0]!.prescriptionId;
    expect((await world.transact(senior, 1, 0, ProductCategory.CATEGORY_PRESCRIPTION, { prescriptionId: rxId })).commit.ok).toBe(true);

    // 3. Powódź: 10 kolejnych uczciwych portfeli kupuje w Aptece Centrum (nowsze receivedAt!)
    for (const pid of ["test01", "test02", "test03", "test04", "test05", "test06", "test07", "test08", "test09", "test10"] as const) {
      const p = await VirtualPhone.create(pid);
      await world.issue(p);
      await world.transact(p, 1, 500, ProductCategory.CATEGORY_MEDICINE);
    }

    // 4. Kurier przenosi pojedynczą 400-bajtową paczkę z Apteki Centrum do Apteki Wola
    const courier = await VirtualPhone.create("honest");
    await world.issue(courier);
    await world.transact(courier, 1, 500, ProductCategory.CATEGORY_MEDICINE);
    await world.transact(courier, 4, 500, ProductCategory.CATEGORY_MEDICINE);

    // 5. Mimo powodzi nowszych portfeli, zarowno FORK jak i e-Recepta MUSZĄ przetrwać w Aptece Wola!
    fraud.rollback();
    const blockedFraud = await world.transact(fraud, 4, 8000, ProductCategory.CATEGORY_MEDICINE);
    expect(blockedFraud.commit.ok).toBe(false);
    if (!blockedFraud.commit.ok) expect(blockedFraud.commit.error).toBe(ErrorCode.FORK_DETECTED);

    senior.takeSnapshot(); // testujemy z użytym już rxId po cofnięciu stanu
    senior.wallet = {
      ...senior.requireWallet(),
      prescriptions: senior.requireWallet().prescriptions.map((r) => ({ ...r, dispensed: false })),
      carriedGossipB64Url: null,
      pendingTx: null,
    };
    const blockedRx = await world.transact(senior, 4, 0, ProductCategory.CATEGORY_PRESCRIPTION, { prescriptionId: rxId });
    expect(blockedRx.commit.ok).toBe(false);
    if (!blockedRx.commit.ok) expect(blockedRx.commit.error).toBe(ErrorCode.RX_ALREADY_DISPENSED);
  });
});
