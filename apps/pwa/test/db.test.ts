import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEMO_MERCHANTS,
  ProductCategory,
  type ClientRollbackSnapshot,
  type ClientWalletState,
  type SettlementLogEntry,
  type TerminalState,
} from "@mtarcza/core";

// Prosta implementacja in-memory interfejsu `idb` na potrzeby testów jednostkowych storage/db.ts.
function createMemoryIdb() {
  const stores = new Map<string, Map<unknown, Record<string, unknown>>>();
  const indexes = new Map<string, { storeName: string; keyPath: string }>();
  const autoInc = new Map<string, number>();

  const makeStoreHandle = (name: string) => {
    const map = stores.get(name)!;
    return {
      get: async (key: unknown) => {
        const v = map.get(key);
        return v ? structuredClone(v) : undefined;
      },
      put: async (val: Record<string, unknown>) => {
        const keyPath =
          name === "client_wallet" ? "profileId" : name === "terminal_settlement_log" ? "id" : "merchantId";
        const key = val[keyPath];
        map.set(key, structuredClone(val));
        return key;
      },
      add: async (val: Record<string, unknown>) => {
        const nextId = (autoInc.get(name) ?? 0) + 1;
        autoInc.set(name, nextId);
        map.set(nextId, structuredClone({ ...val, id: nextId }));
        return nextId;
      },
      delete: async (key: unknown) => {
        map.delete(key);
      },
      clear: async () => {
        map.clear();
      },
      getAll: async () => Array.from(map.values(), (v) => structuredClone(v)),
      createIndex: (idxName: string, keyPath: string) => {
        indexes.set(`${name}:${idxName}`, { storeName: name, keyPath });
      },
      index: (idxName: string) => {
        const meta = indexes.get(`${name}:${idxName}`)!;
        return {
          getAllKeys: async (query: unknown) => {
            const keys: unknown[] = [];
            for (const [k, v] of map.entries()) {
              if (v[meta.keyPath] === query) keys.push(k);
            }
            return keys;
          },
          getAll: async (query: unknown) => {
            const res: unknown[] = [];
            for (const v of map.values()) {
              if (v[meta.keyPath] === query) res.push(structuredClone(v));
            }
            return res;
          },
        };
      },
    };
  };

  const fakeDb = {
    createObjectStore: (name: string) => {
      stores.set(name, new Map());
      return makeStoreHandle(name);
    },
    get: async (name: string, key: unknown) => makeStoreHandle(name).get(key),
    put: async (name: string, val: Record<string, unknown>) => makeStoreHandle(name).put(val),
    delete: async (name: string, key: unknown) => makeStoreHandle(name).delete(key),
    getAll: async (name: string) => makeStoreHandle(name).getAll(),
    getAllFromIndex: async (name: string, idxName: string, query: unknown) =>
      makeStoreHandle(name).index(idxName).getAll(query),
    transaction: (_storeNames: string | string[]) => ({
      store: makeStoreHandle(Array.isArray(_storeNames) ? _storeNames[0]! : _storeNames),
      objectStore: (name: string) => makeStoreHandle(name),
      done: Promise.resolve(),
    }),
  };

  return { fakeDb, stores };
}

let openDbMock: ReturnType<typeof vi.fn>;

vi.mock("idb", () => ({
  openDB: (...args: unknown[]) => openDbMock(...args),
}));

const sampleWallet = (profileId: string): ClientWalletState => ({
  profileId,
  walletId: "00112233445566778899aabbccddeeff",
  walletIdShortHex: "0011223344556677",
  walletCertEnvelopeB64Url: "certB64",
  clientPubkeyB64Url: "pubB64",
  tier: 1,
  maxTotalGrosze: 30_000,
  maxTxGrosze: 8_000,
  validUntilSec: 1_800_000_000,
  txSeq: 1,
  prevTxHashHex: "1111111111111111",
  cumulativeSpentGrosze: 4500,
  pendingTx: null,
  prescriptions: [],
  carriedGossipB64Url: null,
});

describe("storage/db.ts", () => {
  beforeEach(() => {
    vi.resetModules();
    const { fakeDb } = createMemoryIdb();
    openDbMock = vi.fn(async (_name: string, _ver: number, opts?: { upgrade?: (...a: unknown[]) => void }) => {
      opts?.upgrade?.(fakeDb, 0, 1, { done: Promise.resolve() });
      return fakeDb;
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("upgrade inicjuje 5 object stores; katalog terminali startuje pusty (bez kluczy w bundlu)", async () => {
    const dbMod = await import("../src/storage/db");
    expect(await dbMod.loadMerchantDirectory()).toEqual([]);
    expect(openDbMock).toHaveBeenCalledTimes(1);
    expect(openDbMock.mock.calls[0]![1]).toBe(2);
    // Drugie wywołanie korzysta z cache dbPromise
    await dbMod.loadMerchantDirectory();
    expect(openDbMock).toHaveBeenCalledTimes(1);
  });

  it("saveMerchantDirectory zastępuje cały katalog; klucze terminali per punkt", async () => {
    const dbMod = await import("../src/storage/db");
    const entry = (i: number) => ({ ...DEMO_MERCHANTS[i]!, pubkeyB64Url: `PUB${i}` });
    await dbMod.saveMerchantDirectory([entry(0), entry(1)]);
    await dbMod.saveMerchantDirectory([entry(2)]);
    expect((await dbMod.loadMerchantDirectory()).map((m) => m.merchantId)).toEqual([3]);

    const key = { type: "private", extractable: false } as unknown as CryptoKey;
    await dbMod.saveTerminalKey({ merchantId: 5, privateKey: key, publicKeyRawB64Url: "P5", enrolledAtSec: 1 });
    await dbMod.saveTerminalKey({ merchantId: 2, privateKey: key, publicKeyRawB64Url: "P2", enrolledAtSec: 2 });
    expect(await dbMod.listTerminalKeyIds()).toEqual([2, 5]);
    expect((await dbMod.loadTerminalKey(2))?.publicKeyRawB64Url).toBe("P2");
    expect(await dbMod.loadTerminalKey(1)).toBeUndefined();
  });

  it("zarządza rekordem klienta: saveClientWallet i saveRollbackSnapshot nie nadpisują klucza prywatnego", async () => {
    const dbMod = await import("../src/storage/db");
    const fakeKey = { type: "private", extractable: false } as unknown as CryptoKey;

    await dbMod.saveClientRecord({
      profileId: "fraud",
      privateKey: fakeKey,
      publicKeyRawB64Url: "pub65B",
      wallet: null,
      rollbackSnapshot: null,
    });

    const w1 = sampleWallet("fraud");
    await dbMod.saveClientWallet("fraud", w1);
    const snap: ClientRollbackSnapshot = { takenAtMs: 1234, state: w1 };
    await dbMod.saveRollbackSnapshot("fraud", snap);

    const w2: ClientWalletState = { ...w1, txSeq: 2, cumulativeSpentGrosze: 9000 };
    const updated = await dbMod.saveClientWallet("fraud", w2);
    expect(updated.privateKey).toEqual(fakeKey);
    expect(updated.rollbackSnapshot).toEqual(snap);
    expect(updated.wallet?.cumulativeSpentGrosze).toBe(9000);

    await expect(dbMod.saveClientWallet("nieistniejacy", w1)).rejects.toThrow();
    await dbMod.deleteClientRecord("fraud");
    expect(await dbMod.loadClientRecord("fraud")).toBeUndefined();
  });

  it("atomowo zapisuje stan terminala i rejestr (commitTerminalResult, listSettlements, markSynced, resetTerminal)", async () => {
    const dbMod = await import("../src/storage/db");
    const stateM1: TerminalState = {
      merchantId: 1,
      districtId: 1,
      crdt: { version: 1, wallets: [], rxNullifiers: [] },
      flowCounts: { "2->1": 1 },
      pendingRequest: null,
    };
    const stateM2: TerminalState = {
      merchantId: 2,
      districtId: 1,
      crdt: { version: 1, wallets: [], rxNullifiers: [] },
      flowCounts: {},
      pendingRequest: null,
    };

    const entryOld: SettlementLogEntry = {
      merchantId: 1,
      txHashHex: "aaaa",
      receiptEnvelopeB64Url: "env1",
      status: "ACCEPTED",
      amountGrosze: 1000,
      category: ProductCategory.CATEGORY_WATER,
      createdAtMs: 100,
      synced: false,
    };
    const entryNew: SettlementLogEntry = {
      merchantId: 1,
      txHashHex: "bbbb",
      receiptEnvelopeB64Url: "env2",
      status: "ACCEPTED",
      amountGrosze: 2500,
      category: ProductCategory.CATEGORY_FOOD,
      createdAtMs: 200,
      synced: false,
    };
    const entryOtherMerchant: SettlementLogEntry = {
      merchantId: 2,
      txHashHex: "cccc",
      receiptEnvelopeB64Url: "env3",
      status: "ACCEPTED",
      amountGrosze: 3000,
      category: ProductCategory.CATEGORY_FOOD,
      createdAtMs: 300,
      synced: false,
    };

    const saved1 = await dbMod.commitTerminalResult(stateM1, entryOld);
    const saved2 = await dbMod.commitTerminalResult(stateM1, entryNew);
    await dbMod.commitTerminalResult(stateM2, entryOtherMerchant);

    expect(saved1?.id).toBe(1);
    expect(saved2?.id).toBe(2);

    // Sortowanie malejąco po createdAtMs i partycjonowanie po merchantId
    const list1 = await dbMod.listSettlements(1);
    expect(list1.map((e) => e.txHashHex)).toEqual(["bbbb", "aaaa"]);

    // markSynced oznacza wpisy jako zsynchronizowane i zeruje flowCounts w stanie
    await dbMod.markSynced([saved1!.id!, saved2!.id!], { ...stateM1, flowCounts: {} });
    const afterSync = await dbMod.listSettlements(1);
    expect(afterSync.every((e) => e.synced)).toBe(true);
    expect((await dbMod.loadTerminalState(1))?.flowCounts).toEqual({});

    // resetTerminal usuwa tylko stan i wpisy wskazanego terminala
    await dbMod.resetTerminal(1);
    expect(await dbMod.loadTerminalState(1)).toBeUndefined();
    expect(await dbMod.listSettlements(1)).toEqual([]);
    expect((await dbMod.listSettlements(2)).length).toBe(1);
  });

  it("markSyncedDelta: odejmuje tylko wysłane przepływy i nie nadpisuje zmian zrobionych w trakcie wysyłki", async () => {
    const dbMod = await import("../src/storage/db");
    const sentState: TerminalState = {
      merchantId: 1,
      districtId: 1,
      crdt: { version: 1, wallets: [], rxNullifiers: [] },
      flowCounts: { "2->1": 2, "3->1": 1 },
      pendingRequest: null,
    };
    const saved = await dbMod.commitTerminalResult(sentState, {
      merchantId: 1,
      txHashHex: "aaaa",
      receiptEnvelopeB64Url: "env1",
      status: "ACCEPTED",
      amountGrosze: 1000,
      category: ProductCategory.CATEGORY_WATER,
      createdAtMs: 100,
      synced: false,
    });
    const sentFlows = { ...sentState.flowCounts };

    // W trakcie wysyłki kasjer wystawił kod (pendingRequest) i doszło jedno przejście 2->1.
    const pendingRequest = { amountGrosze: 4500 } as unknown as TerminalState["pendingRequest"];
    await dbMod.saveTerminalState({ ...sentState, flowCounts: { "2->1": 3, "3->1": 1 }, pendingRequest });

    const next = await dbMod.markSyncedDelta(1, [saved!.id!], sentFlows);
    expect(next?.flowCounts).toEqual({ "2->1": 1 });
    expect(next?.pendingRequest).toEqual(pendingRequest);
    expect(await dbMod.loadTerminalState(1)).toEqual(next);
    expect((await dbMod.listSettlements(1)).every((e) => e.synced)).toBe(true);
  });

  it("requestPersistentStorage zwraca poprawną flagę przy wsparciu i bez wsparcia navigator.storage", async () => {
    const dbMod = await import("../src/storage/db");

    vi.stubGlobal("navigator", {
      storage: {
        persisted: vi.fn().mockResolvedValue(false),
        persist: vi.fn().mockResolvedValue(true),
      },
    });
    expect(await dbMod.requestPersistentStorage()).toBe(true);

    vi.stubGlobal("navigator", {
      storage: {
        persisted: vi.fn().mockRejectedValue(new Error("unsupported")),
      },
    });
    expect(await dbMod.requestPersistentStorage()).toBe(false);
  });
});
