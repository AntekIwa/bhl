import { describe, expect, it } from "vitest";
import {
  CrdtGossipStore,
  ErrorCode,
  FLAG_FORK_DETECTED,
  GOSSIP_BATCH_MAX_RAW_BYTES,
  GOSSIP_PAYLOAD_MAX_BYTES,
  LOCAL_MAX_HOPS,
  PayloadType,
  createSignedEnvelope,
  encodeEnvelope,
  fromHex,
  importJwkKeyPair,
  pb,
  toHex,
} from "../src/index.js";
import { TEST_MERCHANTS } from "./fixtures.js";

const hexId = (n: number) => n.toString(16).padStart(16, "0");

describe("CrdtGossipStore", () => {
  it("scala dwa rozłączne zakupy po 45 PLN (cumulative_spent = 9000) oraz zachowuje G-Set recept", () => {
    const storeA = new CrdtGossipStore();
    const storeB = new CrdtGossipStore();
    const wallet = hexId(1);

    // Sklep A przyjmuje tx_seq = 1, 4500 gr
    expect(
      storeA.checkAndRecordLocalTx(
        {
          walletIdShortHex: wallet,
          txSeq: 1,
          amountGrosze: 4500,
          cumulativeSpentGrosze: 4500,
          maxTotalGrosze: 30_000,
          txHashHex: hexId(101),
        },
        1000,
      ),
    ).toEqual({ ok: true });

    // Sklep B (jeszcze bez gossipu z A) przyjmuje tx_seq = 2, cumulative = 9000 gr
    expect(
      storeB.checkAndRecordLocalTx(
        {
          walletIdShortHex: wallet,
          txSeq: 2,
          amountGrosze: 4500,
          cumulativeSpentGrosze: 9000,
          maxTotalGrosze: 30_000,
          txHashHex: hexId(102),
        },
        2000,
      ),
    ).toEqual({ ok: true });

    // Sklep B scala paczkę ze Sklepu A -> stan portfela zostaje na max_tx_seq=2, total_spent=9000, brak forka
    const mergeB = storeB.mergeBatch(storeA.buildOutboundBatch(1), 3000);
    expect(mergeB.newForkFlags).toBe(0);
    expect(storeB.getWallet(wallet)?.maxTxSeq).toBe(2);
    expect(storeB.getWallet(wallet)?.totalSpent).toBe(9000);

    // Sklep A scala paczkę ze Sklepu B -> aktualizuje swój stan do 9000 gr
    const mergeA = storeA.mergeBatch(storeB.buildOutboundBatch(2), 4000);
    expect(mergeA.newForkFlags).toBe(0);
    expect(storeA.getWallet(wallet)?.maxTxSeq).toBe(2);
    expect(storeA.getWallet(wallet)?.totalSpent).toBe(9000);
  });

  it("wykrywa forka w mergeBatch (ten sam max_tx_seq, inny last_tx_hash) oraz egzekwuje hop_count <= 4", () => {
    const store1 = new CrdtGossipStore();
    const store2 = new CrdtGossipStore();
    const wallet = hexId(2);

    store1.checkAndRecordLocalTx(
      {
        walletIdShortHex: wallet,
        txSeq: 1,
        amountGrosze: 8000,
        cumulativeSpentGrosze: 8000,
        maxTotalGrosze: 30_000,
        txHashHex: hexId(201),
      },
      1000,
    );
    store2.checkAndRecordLocalTx(
      {
        walletIdShortHex: wallet,
        txSeq: 1,
        amountGrosze: 8000,
        cumulativeSpentGrosze: 8000,
        maxTotalGrosze: 30_000,
        txHashHex: hexId(202),
      },
      1100,
    );

    const mergeRes = store2.mergeBatch(store1.buildOutboundBatch(1), 2000);
    expect(mergeRes.newForkFlags).toBe(1);
    expect((store2.getWallet(wallet)!.flags & FLAG_FORK_DETECTED) !== 0).toBe(true);

    // Kolejna transakcja tego portfela w store2 jest od razu odrzucana
    expect(
      store2.checkAndRecordLocalTx(
        {
          walletIdShortHex: wallet,
          txSeq: 2,
          amountGrosze: 1000,
          cumulativeSpentGrosze: 9000,
          maxTotalGrosze: 30_000,
          txHashHex: hexId(203),
        },
        3000,
      ),
    ).toEqual({ ok: false, error: ErrorCode.FORK_DETECTED });

    // Limit przeskoków hop_count > LOCAL_MAX_HOPS (4)
    const hopTest = new CrdtGossipStore();
    const batchOverHop = {
      source_district: 1,
      wallet_records: [
        {
          wallet_id_short: fromHex(hexId(99)),
          max_tx_seq: 1,
          total_spent: 100,
          flags: 0,
          hop_count: LOCAL_MAX_HOPS, // po odbiorze = 5 > 4 -> odrzuć
          last_tx_hash: fromHex(hexId(99)),
        },
      ],
      rx_records: [
        {
          rx_nullifier: fromHex(hexId(88)),
          hop_count: LOCAL_MAX_HOPS,
        },
      ],
    };
    const hopRes = hopTest.mergeBatch(batchOverHop, 4000);
    expect(hopRes.droppedByHopLimit).toBe(2);
    expect(hopTest.getWallet(hexId(99))).toBeUndefined();
    expect(hopTest.hasRxNullifier(hexId(88))).toBe(false);
  });

  it("checkAndRecordLocalTx: idempotentny retry pending_tx, limity i duplikat rx_nullifier", () => {
    const store = new CrdtGossipStore();
    const wallet = hexId(3);
    const rx = hexId(777);

    // 1. Przekroczenie limitu portfela nie ustawia FLAG_FORK_DETECTED
    expect(
      store.checkAndRecordLocalTx(
        {
          walletIdShortHex: wallet,
          txSeq: 1,
          amountGrosze: 5000,
          cumulativeSpentGrosze: 31_000,
          maxTotalGrosze: 30_000,
          txHashHex: hexId(301),
        },
        1000,
      ),
    ).toEqual({ ok: false, error: ErrorCode.WALLET_LIMIT_EXCEEDED });
    expect(store.getWallet(wallet)).toBeUndefined();

    // 2. Zapis poprawnej tx_seq=1 z e-Receptą
    expect(
      store.checkAndRecordLocalTx(
        {
          walletIdShortHex: wallet,
          txSeq: 1,
          amountGrosze: 0,
          cumulativeSpentGrosze: 0,
          maxTotalGrosze: 30_000,
          txHashHex: hexId(302),
          rxNullifierHex: rx,
        },
        1100,
      ),
    ).toEqual({ ok: true });

    // 3. Idempotentne powtórzenie dokładnie tej samej tx_seq=1 i txHashHex -> OK (bez self-forka)
    expect(
      store.checkAndRecordLocalTx(
        {
          walletIdShortHex: wallet,
          txSeq: 1,
          amountGrosze: 0,
          cumulativeSpentGrosze: 0,
          maxTotalGrosze: 30_000,
          txHashHex: hexId(302),
          rxNullifierHex: rx,
        },
        1200,
      ),
    ).toEqual({ ok: true });

    // 4. Druga próba realizacji tej samej e-Recepty na kolejnym tx_seq -> RX_ALREADY_DISPENSED
    expect(
      store.checkAndRecordLocalTx(
        {
          walletIdShortHex: hexId(4),
          txSeq: 1,
          amountGrosze: 0,
          cumulativeSpentGrosze: 0,
          maxTotalGrosze: 30_000,
          txHashHex: hexId(303),
          rxNullifierHex: rx,
        },
        1300,
      ),
    ).toEqual({ ok: false, error: ErrorCode.RX_ALREADY_DISPENSED });

    // 5. Skok tx_seq w górę przy zaniżonym cumulative (rollback + spalony seq) -> FORK_DETECTED
    store.checkAndRecordLocalTx(
      {
        walletIdShortHex: hexId(5),
        txSeq: 1,
        amountGrosze: 8000,
        cumulativeSpentGrosze: 8000,
        maxTotalGrosze: 30_000,
        txHashHex: hexId(304),
      },
      1400,
    );
    expect(
      store.checkAndRecordLocalTx(
        {
          walletIdShortHex: hexId(5),
          txSeq: 2,
          amountGrosze: 5000,
          cumulativeSpentGrosze: 5000, // < 8000 + 5000
          maxTotalGrosze: 30_000,
          txHashHex: hexId(305),
        },
        1500,
      ),
    ).toEqual({ ok: false, error: ErrorCode.FORK_DETECTED });
  });

  it("buildOutboundBatch priorytetyzuje FORK_DETECTED i RxNullifierRecord oraz mieści kopertę w <= 400 B", async () => {
    const store = new CrdtGossipStore();

    // Zalew bufora: 40 zwykłych wpisów
    for (let i = 1; i <= 40; i++) {
      store.checkAndRecordLocalTx(
        {
          walletIdShortHex: hexId(1000 + i),
          txSeq: 1,
          amountGrosze: 100,
          cumulativeSpentGrosze: 100,
          maxTotalGrosze: 30_000,
          txHashHex: hexId(2000 + i),
        },
        10_000 + i,
      );
    }

    // Dodajemy starszy fork oraz starszą receptę — i tak muszą mieć priorytet nad 40 mikro-transakcjami!
    const forkWallet = hexId(9001);
    store.checkAndRecordLocalTx(
      {
        walletIdShortHex: forkWallet,
        txSeq: 1,
        amountGrosze: 5000,
        cumulativeSpentGrosze: 5000,
        maxTotalGrosze: 30_000,
        txHashHex: hexId(9101),
      },
      100,
    );
    store.checkAndRecordLocalTx(
      {
        walletIdShortHex: forkWallet,
        txSeq: 1,
        amountGrosze: 5000,
        cumulativeSpentGrosze: 5000,
        maxTotalGrosze: 30_000,
        txHashHex: hexId(9102),
      },
      200,
    );

    const rxNullifier = hexId(9002);
    store.checkAndRecordLocalTx(
      {
        walletIdShortHex: hexId(9003),
        txSeq: 1,
        amountGrosze: 0,
        cumulativeSpentGrosze: 0,
        maxTotalGrosze: 30_000,
        txHashHex: hexId(9103),
        rxNullifierHex: rxNullifier,
      },
      300,
    );

    const batch = store.buildOutboundBatch(1);
    const batchBytes = pb.GossipBatch.encode(batch).finish();
    expect(batchBytes.length).toBeLessThanOrEqual(GOSSIP_PAYLOAD_MAX_BYTES);

    // Po podpisaniu koperty cały GossipEnvelope mieści się w GOSSIP_BATCH_MAX_RAW_BYTES = 400 B
    const merchant = TEST_MERCHANTS[0]!;
    const { privateKey } = await importJwkKeyPair(merchant.privateKeyJwk);
    const gossipEnv = await createSignedEnvelope(
      PayloadType.PAYLOAD_GOSSIP_BATCH,
      merchant.merchantId,
      null,
      batchBytes,
      privateKey,
    );
    expect(encodeEnvelope(gossipEnv).length).toBeLessThanOrEqual(GOSSIP_BATCH_MAX_RAW_BYTES);

    // Priorytet: fork i rx są w paczce mimo zalewu 40 zwykłych transakcji
    expect(batch.wallet_records?.some((w) => toHex(w.wallet_id_short!) === forkWallet)).toBe(true);
    expect(batch.rx_records?.some((r) => toHex(r.rx_nullifier!) === rxNullifier)).toBe(true);

    // Roundtrip toJSON / fromJSON
    const restored = CrdtGossipStore.fromJSON(store.toJSON());
    expect(restored.stats()).toEqual(store.stats());
  });
});
