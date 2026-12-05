// Deterministyczny seed demo (Etap 0) — współdzielony przez PWA (offline TerminalPage) i serwer Centrali.
// Źródło: docs/designs/mtarcza-offline-payments.md — moduł 4 (seed.ts).
//
// UWAGA (świadomy kompromis MVP): klucze PRYWATNE CA i terminali demo są jawne i bundlowane w PWA,
// żeby offline TerminalPage mógł podpisywać bez backendu. W produkcji: klucz terminala w sprzętowym
// Keystore, klucz CA wyłącznie w HSM Centrali, a w bundlu tylko CA_PUBKEY_B64URL.
// Wszystkie dane osobowe poniżej są fikcyjne.

import type { MerchantDirectoryEntry } from "./types.js";

/** Klucz JWK pary ECDSA P-256 (z polem `d` = klucz prywatny). Publiczny JWK = bez pola `d`. */
export interface DemoKeyJwk {
  kty: "EC";
  crv: "P-256";
  x: string;
  y: string;
  d: string;
}

// ---------------------------------------------------------------------------
// CA (Centrala) — przypięty klucz publiczny
// ---------------------------------------------------------------------------

/** Klucz prywatny CA demo (używa wyłącznie apps/server). */
export const DEMO_CA_KEY_JWK: DemoKeyJwk = { kty: "EC", crv: "P-256", x: "REyHzNDKe6aWgRSt1o3VA2_gESFk4CcMzjF6rrneQ78", y: "fiJFkWzvWjLDUrxmnrnZKyQ92SKE5fvYvcpGeVO750s", d: "pXj3w7UhcffS9f6NejFfAGCiSQGYMOhfWaqnSFZ8X1I" };

/** Przypięty klucz publiczny CA: 65 B raw P-256 (0x04 || x || y) w Base64url. */
export const CA_PUBKEY_B64URL = "BERMh8zQynumloEUrdaN1QNv4BEhZOAnDM4xeq653kO_fiJFkWzvWjLDUrxmnrnZKyQ92SKE5fvYvcpGeVO750s";

// ---------------------------------------------------------------------------
// Dzielnice i punkty sprzedaży
// ---------------------------------------------------------------------------

export interface DemoDistrict {
  districtId: number;
  name: string;
}

export const DEMO_DISTRICTS: readonly DemoDistrict[] = [
  { districtId: 1, name: "Mokotów" },
  { districtId: 2, name: "Wola" },
];

export interface DemoMerchant extends MerchantDirectoryEntry {
  /** Klucz prywatny terminala demo (offline TerminalPage + testy). */
  privateKeyJwk: DemoKeyJwk;
}

export const DEMO_MERCHANTS: readonly DemoMerchant[] = [
  {
    merchantId: 1,
    name: "Apteka Centrum",
    merchantType: "PHARMACY",
    districtId: 1,
    districtName: "Mokotów",
    pubkeyB64Url: "BHEmUiR2UMM3pZQXxU3ytDE2876CgzBU8voL_GLgiIZEwjLiIVz1QIZfsucHYVXEgIl069dmHsHtrT_Bl--YlyA",
    privateKeyJwk: { kty: "EC", crv: "P-256", x: "cSZSJHZQwzellBfFTfK0MTbzvoKDMFTy-gv8YuCIhkQ", y: "wjLiIVz1QIZfsucHYVXEgIl069dmHsHtrT_Bl--YlyA", d: "ExTzSiLVJusT81PRZKffVx6a7BfpWd2uy8Qq6WhLfGI" },
  },
  {
    merchantId: 2,
    name: "Sklep Spożywczy Kłos",
    merchantType: "GROCERY",
    districtId: 1,
    districtName: "Mokotów",
    pubkeyB64Url: "BDYcfSvcH0trWs_W3fyN7vVb1duHh2nmcEneww5EkHBbnsz1FL7R0ZLAQ9D1WgTXRS2l-GiOQosM98tkt4WCJpM",
    privateKeyJwk: { kty: "EC", crv: "P-256", x: "Nhx9K9wfS2taz9bd_I3u9VvV24eHaeZwSd7DDkSQcFs", y: "nsz1FL7R0ZLAQ9D1WgTXRS2l-GiOQosM98tkt4WCJpM", d: "6qHvrKg8jwBHmne124V2lzHHlTRSwt0_7yKJVM8E7nM" },
  },
  {
    merchantId: 3,
    name: "Piekarnia Róg",
    merchantType: "BAKERY",
    districtId: 1,
    districtName: "Mokotów",
    pubkeyB64Url: "BPUkwAgF4eBI_5LORoCn9HZ3vQ3weS16Y5uMZq9gPZfgDLfInuAoQ7Ylz7SonsoP_yJRr6HXHGm1lIOZ_1EHRh8",
    privateKeyJwk: { kty: "EC", crv: "P-256", x: "9STACAXh4Ej_ks5GgKf0dne9DfB5LXpjm4xmr2A9l-A", y: "DLfInuAoQ7Ylz7SonsoP_yJRr6HXHGm1lIOZ_1EHRh8", d: "jasxJb77ASDnUloBEsx9dDJChjipbRyJLwGhRiyGpL4" },
  },
  {
    merchantId: 4,
    name: "Apteka Wola",
    merchantType: "PHARMACY",
    districtId: 2,
    districtName: "Wola",
    pubkeyB64Url: "BMkG0bPkFmiFlYU95oF_9XU3oOeDP507iuVfR1h3WJ-1_7C0n6iCqiz7-cQWGTCQ_SrhB6w7BKxw6KMEHtb5ReM",
    privateKeyJwk: { kty: "EC", crv: "P-256", x: "yQbRs-QWaIWVhT3mgX_1dTeg54M_nTuK5V9HWHdYn7U", y: "_7C0n6iCqiz7-cQWGTCQ_SrhB6w7BKxw6KMEHtb5ReM", d: "565FLP52gXBwx_ZYywGcMiLMsuBJrduMPhTBDyNSFlo" },
  },
  {
    merchantId: 5,
    name: "Market Wola",
    merchantType: "GROCERY",
    districtId: 2,
    districtName: "Wola",
    pubkeyB64Url: "BLYwwbMgdPXPFVkvBlS_u8jVT3V_2FTNAu0i1hCCywzUw6MQIWdLy8ANg-XfAB-S0NaCDAxmmh5C7Qo0QFKLz5M",
    privateKeyJwk: { kty: "EC", crv: "P-256", x: "tjDBsyB09c8VWS8GVL-7yNVPdX_YVM0C7SLWEILLDNQ", y: "w6MQIWdLy8ANg-XfAB-S0NaCDAxmmh5C7Qo0QFKLz5M", d: "9A71lU5jcE2i-EgoaeEMICihLIZ1jd0MPc1wDXz50D8" },
  },
  {
    merchantId: 6,
    name: "Punkt Wody",
    merchantType: "WATER_POINT",
    districtId: 2,
    districtName: "Wola",
    pubkeyB64Url: "BE8eNjKeMC9wKKdcz9N87PSgmTkH_bK9gGW6TFFaIkpRp1bZS2ujFnHmgfjHh21AEodDgnlXdiI4SYH1gzv-scA",
    privateKeyJwk: { kty: "EC", crv: "P-256", x: "Tx42Mp4wL3Aop1zP03zs9KCZOQf9sr2AZbpMUVoiSlE", y: "p1bZS2ujFnHmgfjHh21AEodDgnlXdiI4SYH1gzv-scA", d: "3bc-W_GU5CLdXmcqPgbSP6dyWIWAsDrVq2k2CgF6bwA" },
  },
];

/** Publiczny katalog kluczy terminali (bez kluczy prywatnych) — treść GET /api/merchants/directory. */
export const DEMO_MERCHANT_DIRECTORY: readonly MerchantDirectoryEntry[] = DEMO_MERCHANTS.map(
  ({ privateKeyJwk: _privateKeyJwk, ...entry }) => entry,
);

export function findDemoMerchant(merchantId: number): DemoMerchant | undefined {
  return DEMO_MERCHANTS.find((m) => m.merchantId === merchantId);
}

// ---------------------------------------------------------------------------
// Profile obywateli (baza Centrali)
// ---------------------------------------------------------------------------

export interface DemoPrescriptionSeed {
  prescriptionId: string;
  /** 16 B losowa sól wystawcy (Base64url) — stała, żeby rx_nullifier był deterministyczny w demo. */
  saltB64Url: string;
  drugLabel: string;
  priceGrosze: number;
}

export type DemoProfileId = "senior" | "honest" | "fraud" | `test${string}`;

export interface DemoCitizen {
  profileId: DemoProfileId;
  displayName: string;
  /** SHA-256 hex z fikcyjnego numeru PESEL (Centrala nie przechowuje jawnego PESEL-u). */
  peselHash: string;
  bankAccountId: string;
  tier: 1 | 2;
  prescriptions: DemoPrescriptionSeed[];
}

export const DEMO_CITIZENS: readonly DemoCitizen[] = [
  {
    profileId: "senior",
    displayName: "Senior 65+",
    peselHash: "7cd7cb1718b2b14b4f37edff104d5e8d6cbc21b0b6c0c690f8c597df5c7406bd",
    bankAccountId: "PL-DEMO-0001-SENIOR",
    tier: 1,
    prescriptions: [
      {
        prescriptionId: "RX-INS-2026-001",
        saltB64Url: "WhulET0C6k2m2IbzqueyJA",
        drugLabel: "Insulina 100 j.m.",
        priceGrosze: 0,
      },
    ],
  },
  {
    profileId: "honest",
    displayName: "Uczciwy Klient",
    peselHash: "a09b0b96ab6b82622a159d24501f7549bceb4910594143281c4e56b539a8e191",
    bankAccountId: "PL-DEMO-0002-HONEST",
    tier: 1,
    prescriptions: [],
  },
  {
    profileId: "fraud",
    displayName: "Oszust",
    peselHash: "c73b56818d5f8bc077ebbb232467b175622f22a9152434ae8c351b2ffaacc3e2",
    bankAccountId: "PL-DEMO-0003-FRAUD",
    tier: 1,
    prescriptions: [],
  },
  ...testCitizens(),
];

/** 10 kont testowych (np. po jednym na telefon testera). PESEL-e fikcyjne: SHA-256 z "TEST-PESEL-NN". */
function testCitizens(): DemoCitizen[] {
  const peselHashes = [
    "bcd9f9e73c1c8e0858e57d72ae5f59cd6dabce6defff8217d2803a937e22c5e3",
    "523bcbba32c28da800ad780da9199c9b7467eb73966526afae80afa007f8a7f5",
    "b035d1ddfe8bbcc250eacbbcc729b712a0b3099aa19a0c11e73dd595b0f08c88",
    "fafa6ab717ec7467df458467059f49e8ba1a343282c6045affd1ecccb5fd20eb",
    "26507c21b16876850dda7d4643a048f4f6daa38d0a6a3c51d7afb66aaf712d08",
    "af719ab93ef7e247dfe4e5291954033418a93fa301d8b6e882f53a34bd0192f1",
    "49d55e5cb84b4b5221df66e8622f747d080dac399de81d26988b3470128c4bae",
    "c104f36297ec89e199a3f9707c02d3efebbc0599dd257deaa39e8ac36c67ff23",
    "b2fa0fec26a36d548e7020db16c729ffc5986ae860847ece6ae56444494db166",
    "d4dfe756448fc354a58ca536a0cd7d52c80d96a6e9bd31c911538a7b93bb6fe6",
  ];
  return peselHashes.map((peselHash, i) => {
    const nn = String(i + 1).padStart(2, "0");
    return {
      profileId: `test${nn}`,
      displayName: `Tester ${nn}`,
      peselHash,
      bankAccountId: `PL-TEST-00${nn}`,
      tier: 1,
      prescriptions: [],
    };
  });
}

export function findDemoCitizen(profileId: DemoProfileId): DemoCitizen | undefined {
  return DEMO_CITIZENS.find((c) => c.profileId === profileId);
}
