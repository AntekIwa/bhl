// Spec-Conformance Suite: Maszyny stanów i zachowanie stanu (Klient, Terminal/CRDT, Centrala).
// Weryfikuje poprawne przejścia stanów, idempotentność, anulowanie (płatności i e-Recepty),
// serializację stanu CRDT oraz cykl życia 7-dniowego certyfikatu i rozliczeń.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CrdtGossipStore,
  DEFAULT_LEASE_SECONDS,
  ErrorCode,
  FLAG_FORK_DETECTED,
  GENESIS_TX_HASH_HEX,
  GOSSIP_PAYLOAD_MAX_BYTES,
  LOCAL_MAX_HOPS,
  ProductCategory,
  clientCancelPending,
  clientParseRequest,
  clientProcessRequestAndSign,
  decodeQrFrame,
  envelopeToB64Url,
  fromHex,
  openPaymentReceipt,
  pb,
  toHex,
} from "@mtarcza/core";
import { VirtualPhone, VirtualWorld } from "./helpers/world.js";

let world: VirtualWorld;

beforeEach(async () => {
  world = await VirtualWorld.create();
});

afterEach(async () => {
  await world.close();
});

describe("1. Maszyna stanów portfela klienta (ClientWalletState)", () => {
  it("stan początkowy po wydaniu certyfikatu ma txSeq=0, genesis prevTxHash, cumulative=0, pendingTx=null", async () => {
    const senior = await VirtualPhone.create("senior");
    const w = await world.issue(senior);

    expect(w.txSeq).toBe(0);
    expect(w.prevTxHashHex).toBe(GENESIS_TX_HASH_HEX);
    expect(w.cumulativeSpentGrosze).toBe(0);
    expect(w.pendingTx).toBeNull();
    expect(w.carriedGossipB64Url).toBeNull();
    expect(w.validUntilSec).toBe(world.clockSec + DEFAULT_LEASE_SECONDS);
    expect(w.prescriptions).toHaveLength(1);
    expect(w.prescriptions[0]!.dispensed).toBe(false);
  });

  it("łańcuch hashów prev_tx_hash łączy kolejne paragony (genesis -> H1 -> H2 -> H3)", async () => {
    const honest = await VirtualPhone.create("honest");
    await world.issue(honest);

    const tx1 = await world.transact(honest, 2, 1000, ProductCategory.CATEGORY_WATER);
    const tx2 = await world.transact(honest, 3, 2000, ProductCategory.CATEGORY_FOOD);
    const tx3 = await world.transact(honest, 5, 3000, ProductCategory.CATEGORY_FOOD);

    const o1 = await openPaymentReceipt(decodeQrFrame(tx1.receiptQrText).primary!, world.trust);
    const o2 = await openPaymentReceipt(decodeQrFrame(tx2.receiptQrText).primary!, world.trust);
    const o3 = await openPaymentReceipt(decodeQrFrame(tx3.receiptQrText).primary!, world.trust);
    if (!o1.ok || !o2.ok || !o3.ok) throw new Error("Failed to open receipts");

    expect(o1.value.txSeq).toBe(1);
    expect(o1.value.prevTxHashHex).toBe(GENESIS_TX_HASH_HEX);

    expect(o2.value.txSeq).toBe(2);
    expect(o2.value.prevTxHashHex).toBe(o1.value.txHashHex);
    expect(o2.value.cumulativeSpentGrosze).toBe(3000);

    expect(o3.value.txSeq).toBe(3);
    expect(o3.value.prevTxHashHex).toBe(o2.value.txHashHex);
    expect(o3.value.cumulativeSpentGrosze).toBe(6000);

    expect(honest.requireWallet().prevTxHashHex).toBe(o3.value.txHashHex);
    expect(honest.requireWallet().cumulativeSpentGrosze).toBe(6000);
  });

  it("idempotentne ponowienie pendingTx zwraca identyczny QR #2, a anulowanie płatności pali tx_seq bez fałszywego forka", async () => {
    const honest = await VirtualPhone.create("honest");
    await world.issue(honest);
    const klos = await world.terminal(2);

    // Transakcja #1 — udana (tx_seq = 1, 50 PLN)
    const ok1 = await world.transact(honest, 2, 5000, ProductCategory.CATEGORY_FOOD);
    expect(ok1.commit.ok).toBe(true);

    // Transakcja #2 — klient podpisuje QR #2 (tx_seq = 2, 40 PLN), ale kasjer NIE skanuje
    const req2 = await klos.createRequest(4000, ProductCategory.CATEGORY_FOOD, world.advance(20));
    const p2 = await clientParseRequest(honest.requireWallet(), req2.qrText, world.trust, world.clockSec);
    if (!p2.ok) throw new Error(p2.error);
    const s2 = await clientProcessRequestAndSign(
      honest.requireWallet(),
      p2.value,
      honest.client,
      {},
      world.clockSec * 1000,
    );
    honest.wallet = s2.nextWallet;

    expect(honest.wallet.txSeq).toBe(2);
    expect(honest.wallet.cumulativeSpentGrosze).toBe(9000);
    expect(honest.wallet.pendingTx?.qrText).toBe(s2.qrText);

    // Ponowne podpisanie tego samego żądania = 100% idempotentny kod QR #2
    const s2Retry = await clientProcessRequestAndSign(
      honest.wallet,
      p2.value,
      honest.client,
      {},
      world.clockSec * 1000 + 5000,
    );
    expect(s2Retry.qrText).toBe(s2.qrText);
    expect(s2Retry.nextWallet.txSeq).toBe(2);

    // Anulowanie niezeskanowanej transakcji: tx_seq=2 spalony, saldo wraca do 5000 gr
    honest.cancelPending();
    expect(honest.wallet.pendingTx).toBeNull();
    expect(honest.wallet.txSeq).toBe(2);
    expect(honest.wallet.cumulativeSpentGrosze).toBe(5000);

    // Kolejna transakcja w tym samym sklepie dostaje tx_seq=3 (skok 1 -> 3!) i przechodzi bez FORK_DETECTED
    const ok3 = await world.transact(honest, 2, 4000, ProductCategory.CATEGORY_FOOD);
    expect(ok3.commit.ok).toBe(true);
    expect(honest.requireWallet().txSeq).toBe(3);
    expect(honest.requireWallet().cumulativeSpentGrosze).toBe(9000);

    // Centrala też akceptuje skok 1 -> 3 z zerową liczbą forków
    await world.syncAllTerminals();
    const t = await world.telemetry();
    expect(t.detectedForks).toHaveLength(0);
  });

  it("anulowanie niezeskanowanej e-Recepty (clientCancelPending) MUSI przywrócić stan dispensed=false, aby senior nie stracił leku", async () => {
    const senior = await VirtualPhone.create("senior");
    await world.issue(senior);
    const rxId = senior.requireWallet().prescriptions[0]!.prescriptionId;
    const apteka = await world.terminal(1);

    // Farmaceuta wystawia QR #1 dla e-Recepty, senior podpisuje QR #2, ale skan się nie udaje (anulowanie)
    const req1 = await apteka.createRequest(0, ProductCategory.CATEGORY_PRESCRIPTION, world.advance(10));
    const p1 = await clientParseRequest(senior.requireWallet(), req1.qrText, world.trust, world.clockSec);
    if (!p1.ok) throw new Error(p1.error);
    const s1 = await clientProcessRequestAndSign(
      senior.requireWallet(),
      p1.value,
      senior.client,
      { prescriptionId: rxId },
      world.clockSec * 1000,
    );
    expect(s1.nextWallet.prescriptions[0]!.dispensed).toBe(true);

    // Senior klika „Anuluj (wycofaj numer tx)”, bo farmaceuta nie zeskanował kodu i wystawił nowy
    const cancelled = clientCancelPending(s1.nextWallet);
    expect(cancelled.pendingTx).toBeNull();
    expect(
      cancelled.prescriptions[0]!.dispensed,
      "Po anulowaniu niezeskanowanej e-Recepty flaga dispensed MUSI wrócić na false — inaczej senior trwale traci dostęp do leku!",
    ).toBe(false);
  });

  it("przekazywanie carriedGossip: klient dostarcza stary Gossip do Sklepu B i zabiera świeży Gossip ze Sklepu B", async () => {
    const honest = await VirtualPhone.create("honest");
    await world.issue(honest);

    // Zakup w Kłosie (Mokotów, ID 2) -> klient nie miał starego gossipu, dostaje gossip Kłosa
    const tx1 = await world.transact(honest, 2, 1000, ProductCategory.CATEGORY_WATER);
    expect(decodeQrFrame(tx1.receiptQrText).gossip).toBeNull();
    const carriedFromKlos = honest.requireWallet().carriedGossipB64Url;
    expect(carriedFromKlos).not.toBeNull();
    expect(carriedFromKlos).toBe(envelopeToB64Url(decodeQrFrame(tx1.reqQrText).gossip!));

    // Zakup w Market Wola (Wola, ID 5) -> QR #2 niesie gossip Kłosa, a klient zabiera gossip Market Wola
    const tx2 = await world.transact(honest, 5, 1200, ProductCategory.CATEGORY_FOOD);
    const deliveredGossip = decodeQrFrame(tx2.receiptQrText).gossip;
    expect(deliveredGossip).not.toBeNull();
    expect(envelopeToB64Url(deliveredGossip!)).toBe(carriedFromKlos);
    expect(honest.requireWallet().carriedGossipB64Url).toBe(envelopeToB64Url(decodeQrFrame(tx2.reqQrText).gossip!));

    // Market Wola zliczył 1-skokowy przepływ Mokotów (1) -> Wola (2)
    const marketWola = await world.terminal(5);
    expect(marketWola.state.flowCounts["1->2"]).toBe(1);
  });
});

describe("2. Maszyna stanów terminala i silnika CRDT Gossip", () => {
  it("hop_count rośnie o +1 przy scalaniu, bierze min(hop_count) dla duplikatów i odrzuca hop > 4", () => {
    const store = new CrdtGossipStore();
    const wA = fromHex("0102030405060708");
    const wExpired = fromHex("1112131415161718");
    const rxOk = fromHex("a1a2a3a4a5a6a7a8");
    const rxExpired = fromHex("b1b2b3b4b5b6b7b8");

    // Paczka z hop_count = 3 -> po odbiorze ma hop_count = 4 (dozwolone)
    // Paczka z hop_count = 4 -> po odbiorze byłoby hop_count = 5 > LOCAL_MAX_HOPS (odrzucone!)
    const merge1 = store.mergeBatch(
      {
        source_district: 1,
        wallet_records: [
          {
            wallet_id_short: wA,
            max_tx_seq: 1,
            total_spent: 5000,
            flags: 0,
            hop_count: 3,
            last_tx_hash: fromHex("aa".repeat(8)),
          },
          {
            wallet_id_short: wExpired,
            max_tx_seq: 1,
            total_spent: 5000,
            flags: 0,
            hop_count: LOCAL_MAX_HOPS,
            last_tx_hash: fromHex("bb".repeat(8)),
          },
        ],
        rx_records: [
          { rx_nullifier: rxOk, hop_count: 3 },
          { rx_nullifier: rxExpired, hop_count: LOCAL_MAX_HOPS },
        ],
      },
      1000,
    );

    expect(merge1.walletRecordsMerged).toBe(1);
    expect(merge1.rxRecordsAdded).toBe(1);

    // Ponowne nadejście wA krótszą ścieżką (incoming hop=1 -> nextHop=2) obniża hop_count do min(4, 2) = 2
    store.mergeBatch(
      {
        source_district: 1,
        wallet_records: [
          {
            wallet_id_short: wA,
            max_tx_seq: 1,
            total_spent: 5000,
            flags: 0,
            hop_count: 1,
            last_tx_hash: fromHex("aa".repeat(8)),
          },
        ],
        rx_records: [{ rx_nullifier: rxOk, hop_count: 0 }],
      },
      2000,
    );

    const json = store.toJSON();
    expect(json.wallets).toHaveLength(1);
    expect(json.wallets[0]!.hopCount).toBe(2);
    expect(json.rxNullifiers).toHaveLength(1);
    expect(json.rxNullifiers[0]!.hopCount).toBe(1);
  });

  it("bezstratna serializacja toJSON() -> fromJSON() zachowuje portfele, flagi FORK, recepty i priorytet pakowania", () => {
    const store = new CrdtGossipStore();
    for (let i = 1; i <= 20; i++) {
      const id = i.toString(16).padStart(16, "0");
      store.checkAndRecordLocalTx(
        {
          walletIdShortHex: id,
          txSeq: 1,
          amountGrosze: 1000,
          cumulativeSpentGrosze: 1000,
          maxTotalGrosze: 30_000,
          txHashHex: id,
        },
        i * 1000,
      );
    }
    // Jeden portfel z flagą FORK oraz jedna e-Recepta (starsze niż najnowsze portfele — muszą wygrać priorytetem!)
    const forkId = "ff".repeat(8);
    store.checkAndRecordLocalTx(
      {
        walletIdShortHex: forkId,
        txSeq: 1,
        amountGrosze: 8000,
        cumulativeSpentGrosze: 8000,
        maxTotalGrosze: 30_000,
        txHashHex: "11".repeat(8),
      },
      500,
    );
    const forkRes = store.checkAndRecordLocalTx(
      {
        walletIdShortHex: forkId,
        txSeq: 1,
        amountGrosze: 8000,
        cumulativeSpentGrosze: 8000,
        maxTotalGrosze: 30_000,
        txHashHex: "22".repeat(8),
      },
      600,
    );
    expect(forkRes.ok).toBe(false);

    const rxNullifier = "cc".repeat(8);
    store.checkAndRecordLocalTx(
      {
        walletIdShortHex: "ee".repeat(8),
        txSeq: 1,
        amountGrosze: 0,
        cumulativeSpentGrosze: 0,
        maxTotalGrosze: 30_000,
        txHashHex: "33".repeat(8),
        rxNullifierHex: rxNullifier,
      },
      700,
    );

    const restored = CrdtGossipStore.fromJSON(structuredClone(store.toJSON()));
    const batch = restored.buildOutboundBatch(1, GOSSIP_PAYLOAD_MAX_BYTES);
    const encoded = pb.GossipBatch.encode(batch).finish();

    expect(encoded.length).toBeLessThanOrEqual(GOSSIP_PAYLOAD_MAX_BYTES);
    const hasFork = (batch.wallet_records ?? []).some(
      (w) => toHex(w.wallet_id_short!) === forkId && ((w.flags ?? 0) & FLAG_FORK_DETECTED) !== 0,
    );
    const hasRx = (batch.rx_records ?? []).some((r) => toHex(r.rx_nullifier!) === rxNullifier);
    expect(hasFork, "Rekord z FLAG_FORK_DETECTED musi znaleźć się na szczycie paczki po odtworzeniu z JSON").toBe(true);
    expect(hasRx, "Rekord RxNullifierRecord musi przetrwać pakowanie po odtworzeniu z JSON").toBe(true);
  });

  it("1-skokowe flowCounts ignoruje przejścia w tej samej dzielnicy i nie dubluje delt po synchronizacji", async () => {
    const honest = await VirtualPhone.create("honest");
    await world.issue(honest);

    // Przejście w ramach Mokotowa: Kłos (1) -> Piekarnia Róg (1) => brak przepływu między dzielnicami
    await world.transact(honest, 2, 1000);
    await world.transact(honest, 3, 1000);
    const rog = await world.terminal(3);
    expect(rog.state.flowCounts).toEqual({});

    // Przejście Mokotów (1) -> Wola (2): Piekarnia Róg -> Market Wola => flow 1->2 = 1
    await world.transact(honest, 5, 1000);
    const marketWola = await world.terminal(5);
    expect(marketWola.state.flowCounts).toEqual({ "1->2": 1 });

    // Sync #1 wysyła deltę 1->2 = 1 i zeruje licznik terminala
    await world.syncTerminal(5);
    expect(marketWola.state.flowCounts).toEqual({});
    expect((await world.telemetry()).districtFlows).toEqual([
      { fromDistrict: "Mokotów", toDistrict: "Wola", crossingCount: 1 },
    ]);

    // Drugie przejście Mokotów -> Wola + Sync #2 zwiększa sumę dokładnie do 2
    await world.transact(honest, 2, 1000);
    await world.transact(honest, 5, 1000);
    await world.syncTerminal(5);
    expect((await world.telemetry()).districtFlows).toEqual([
      { fromDistrict: "Mokotów", toDistrict: "Wola", crossingCount: 2 },
    ]);
  });
});

describe("3. Maszyna stanów Centrali (dzierżawa 7-dniowa, handover, idempotencja syncu)", () => {
  it("cykl życia certyfikatu: issue -> 409 na 2. telefonie -> odnowienie na tym samym -> revoke -> handover -> mapowanie starego wallet_id", async () => {
    const phoneA = await VirtualPhone.create("fraud");
    const phoneB = await VirtualPhone.create("fraud");

    const wA1 = await world.issue(phoneA);

    // Drugi telefon z tym samym PESEL bez zwrotu -> 409 ACTIVE_LEASE_CONFLICT
    const conflict = await world.issueRaw(phoneB);
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json().code).toBe(ErrorCode.ACTIVE_LEASE_CONFLICT);

    // Ten sam telefon może odnowić certyfikat (ten sam wallet_id — odnowienie nie daje nowego limitu)
    const wA2 = await world.issue(phoneA);
    expect(wA2.walletId).toBe(wA1.walletId);

    // Zapisujemy stan starego telefonu przed unieważnieniem, unieważniamy i przenosimy na phoneB
    phoneA.takeSnapshot();
    const revokeRes = await world.revoke(phoneA);
    expect(revokeRes.statusCode).toBe(200);
    expect(revokeRes.json().revoked).toBe(true);

    // Po zwrocie phoneB dostaje aktywny certyfikat
    const wB = await world.issue(phoneB);
    expect(wB.walletId).not.toBe(wA2.walletId);

    // Opóźniony podwójny wydatek ze starego telefonu nadal mapuje się na bankAccountId oszusta!
    await world.transact(phoneA, 2, 5000);
    phoneA.rollback();
    await world.transact(phoneA, 5, 5000);
    await world.syncAllTerminals();

    const t = await world.telemetry();
    expect(t.detectedForks).toHaveLength(1);
    expect(t.detectedForks[0]!.walletId).toBe(wA2.walletId);
    expect(t.detectedForks[0]!.bankAccountId).toBe(phoneA.citizen.bankAccountId);
  });

  it("wygaśnięcie 7-dniowego certyfikatu odblokowuje wydanie nowego certyfikatu na inny telefon", async () => {
    const lostPhone = await VirtualPhone.create("honest");
    const newPhone = await VirtualPhone.create("honest");
    await world.issue(lostPhone);

    // Tuż przed końcem 7 dni nadal 409
    world.advance(DEFAULT_LEASE_SECONDS - 10);
    expect((await world.issueRaw(newPhone)).statusCode).toBe(409);

    // Po upływie 7 dni nowy telefon dostaje certyfikat
    world.advance(11);
    expect((await world.issueRaw(newPhone)).statusCode).toBe(200);
  });

  it("idempotencja POST /api/sync: powtórzenie tych samych bajtów ignoruje duplikaty, nie tworzy forków i nie dubluje przepływów", async () => {
    const honest = await VirtualPhone.create("honest");
    await world.issue(honest);

    await world.transact(honest, 2, 1500, ProductCategory.CATEGORY_WATER);
    await world.transact(honest, 5, 2500, ProductCategory.CATEGORY_FOOD);

    const marketWola = await world.terminal(5);
    const { body } = await marketWola.buildUnsyncedUpload();

    const first = await world.postSyncRaw(body);
    expect(first.statusCode).toBe(200);
    expect(first.json()).toMatchObject({ acceptedReceipts: 1, duplicateIgnored: 0, newForksDetected: 0 });

    const retry = await world.postSyncRaw(body);
    expect(retry.statusCode).toBe(200);
    expect(retry.json()).toMatchObject({ acceptedReceipts: 0, duplicateIgnored: 1, newForksDetected: 0 });

    const t = await world.telemetry();
    expect(t.districtFlows).toEqual([{ fromDistrict: "Mokotów", toDistrict: "Wola", crossingCount: 1 }]);
    expect(t.settlements.find((s) => s.merchantId === 5)).toMatchObject({ txCount: 1, totalGrosze: 2500 });
  });
});
