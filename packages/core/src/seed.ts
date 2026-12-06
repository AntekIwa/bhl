// Deterministyczny seed demo (Etap 0) — współdzielony przez PWA (offline TerminalPage) i serwer Centrali.
// Źródło: docs/designs/mtarcza-offline-payments.md — moduł 4 (seed.ts).
//
// Klucze terminali NIE są w kodzie: każdy terminal generuje własną parę przy aktywacji (kod ze sztabu).
// UWAGA (świadomy kompromis MVP): klucz PRYWATNY CA demo jest jawny w tym pliku (używa go tylko apps/server;
// tree-shaking usuwa go z bundla PWA). W produkcji: klucz CA wyłącznie w HSM Centrali.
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
export const DEMO_CA_KEY_JWK: DemoKeyJwk = {
  kty: "EC",
  crv: "P-256",
  x: "REyHzNDKe6aWgRSt1o3VA2_gESFk4CcMzjF6rrneQ78",
  y: "fiJFkWzvWjLDUrxmnrnZKyQ92SKE5fvYvcpGeVO750s",
  d: "pXj3w7UhcffS9f6NejFfAGCiSQGYMOhfWaqnSFZ8X1I",
};

/** Przypięty klucz publiczny CA: 65 B raw P-256 (0x04 || x || y) w Base64url. */
export const CA_PUBKEY_B64URL =
  "BERMh8zQynumloEUrdaN1QNv4BEhZOAnDM4xeq653kO_fiJFkWzvWjLDUrxmnrnZKyQ92SKE5fvYvcpGeVO750s";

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
  { districtId: 3, name: "Śródmieście" },
  { districtId: 4, name: "Praga-Południe" },
  { districtId: 5, name: "Ursynów" },
  { districtId: 6, name: "Bielany" },
];

/**
 * Punkt sprzedaży demo: same metadane. Klucza prywatnego nie ma w kodzie: terminal generuje parę kluczy
 * na urządzeniu (extractable: false) i rejestruje klucz publiczny w Centrali kodem aktywacyjnym ze sztabu.
 * Klucz publiczny trafia do katalogu GET /api/merchants/directory.
 */
export type DemoMerchant = Omit<MerchantDirectoryEntry, "pubkeyB64Url">;

export const DEMO_MERCHANTS: readonly DemoMerchant[] = [
  { merchantId: 1, name: "Apteka Centrum", merchantType: "PHARMACY", districtId: 1, districtName: "Mokotów" },
  { merchantId: 2, name: "Sklep Spożywczy Kłos", merchantType: "GROCERY", districtId: 1, districtName: "Mokotów" },
  { merchantId: 3, name: "Piekarnia Róg", merchantType: "BAKERY", districtId: 1, districtName: "Mokotów" },
  { merchantId: 4, name: "Apteka Wola", merchantType: "PHARMACY", districtId: 2, districtName: "Wola" },
  { merchantId: 5, name: "Market Wola", merchantType: "GROCERY", districtId: 2, districtName: "Wola" },
  { merchantId: 6, name: "Punkt Wody", merchantType: "WATER_POINT", districtId: 2, districtName: "Wola" },
  { merchantId: 7, name: "Apteka Śródmieście", merchantType: "PHARMACY", districtId: 3, districtName: "Śródmieście" },
  { merchantId: 8, name: "Sklep Centralny", merchantType: "GROCERY", districtId: 3, districtName: "Śródmieście" },
  {
    merchantId: 9,
    name: "Punkt Wody Śródmieście",
    merchantType: "WATER_POINT",
    districtId: 3,
    districtName: "Śródmieście",
  },
  { merchantId: 10, name: "Apteka Grochów", merchantType: "PHARMACY", districtId: 4, districtName: "Praga-Południe" },
  { merchantId: 11, name: "Sklep Saska Kępa", merchantType: "GROCERY", districtId: 4, districtName: "Praga-Południe" },
  { merchantId: 12, name: "Piekarnia Kamionek", merchantType: "BAKERY", districtId: 4, districtName: "Praga-Południe" },
  { merchantId: 13, name: "Apteka Kabaty", merchantType: "PHARMACY", districtId: 5, districtName: "Ursynów" },
  { merchantId: 14, name: "Market Ursynów", merchantType: "GROCERY", districtId: 5, districtName: "Ursynów" },
  { merchantId: 15, name: "Punkt Wody Natolin", merchantType: "WATER_POINT", districtId: 5, districtName: "Ursynów" },
  { merchantId: 16, name: "Apteka Bielany", merchantType: "PHARMACY", districtId: 6, districtName: "Bielany" },
  { merchantId: 17, name: "Sklep Marymont", merchantType: "GROCERY", districtId: 6, districtName: "Bielany" },
  { merchantId: 18, name: "Piekarnia Wawrzyszew", merchantType: "BAKERY", districtId: 6, districtName: "Bielany" },
];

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

export type DemoProfileId = "senior" | "honest" | "fraud" | `client${number}` | `fraud${number}`;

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

/** Konta testowe (po jednym na telefon testera): 5 zwykłych klientów (Klient 1 i 2 z darmową e-Receptą)
 *  i 2 oszustów. PESEL-e fikcyjne: SHA-256 z "TEST-KLIENT-NN" / "TEST-FRAUD-NN". */
function testCitizens(): DemoCitizen[] {
  const clients = [
    "9e72008fcebd31faf24d57b3b644ebb4b258d2edcd0d8ef797537c32bc089ab5",
    "fbb7657beb299f72f32e1f90ec6151c4901d51d391fa7effacb816252778a42f",
    "02c441114706477e5a3b0803000b6e39368156d8e522e731dc717a4aceb56eaf",
    "17a30b20474694178f8123e049cd604e4bd7b4cddfe59a2138768636bdc7d9cb",
    "a03aa72feff40aa7dc4d523af8f3e150eab5643365b1f0651ba938229a9b6834",
  ];
  const clientPrescriptions: DemoPrescriptionSeed[][] = [
    [
      {
        prescriptionId: "RX-TEST-2026-001",
        saltB64Url: "L93Nd326T2eo9fIXTgqiTA",
        drugLabel: "Metformina 500 mg",
        priceGrosze: 0,
      },
    ],
    [
      {
        prescriptionId: "RX-TEST-2026-002",
        saltB64Url: "Ehju2Fxyco6rX-dgQ9rKjw",
        drugLabel: "Salbutamol (inhalator)",
        priceGrosze: 0,
      },
    ],
  ];
  const frauds = [
    "25193fce433a662d015e85a110bff1a458f10acc82bafae25a2d7fef4dee3071",
    "e1efaaff8148a39c2e9a26eb593dee96644bea753d5e74857d589c253783403d",
  ];
  return [
    ...clients.map((peselHash, i): DemoCitizen => ({
      profileId: `client${i + 1}`,
      displayName: clientPrescriptions[i] ? `Klient ${i + 1} (e-Recepta)` : `Klient ${i + 1}`,
      peselHash,
      bankAccountId: `PL-TEST-KLIENT-0${i + 1}`,
      tier: 1,
      prescriptions: clientPrescriptions[i] ?? [],
    })),
    ...frauds.map((peselHash, i): DemoCitizen => ({
      profileId: `fraud${i + 1}`,
      displayName: `Oszust ${i + 1}`,
      peselHash,
      bankAccountId: `PL-TEST-FRAUD-0${i + 1}`,
      tier: 1,
      prescriptions: [],
    })),
  ];
}

export function findDemoCitizen(profileId: DemoProfileId): DemoCitizen | undefined {
  return DEMO_CITIZENS.find((c) => c.profileId === profileId);
}
