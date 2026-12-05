// Klucze terminali WYŁĄCZNIE do testów jednostkowych rdzenia (nie trafiają do pakietu ani bundla PWA).
// Produkcyjne terminale generują własne klucze przy aktywacji w Centrali.
import type { DemoKeyJwk, MerchantDirectoryEntry } from "../src/index.js";

export interface TestMerchant extends MerchantDirectoryEntry {
  privateKeyJwk: DemoKeyJwk;
}

export const TEST_MERCHANTS: readonly TestMerchant[] = [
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

export const TEST_MERCHANT_DIRECTORY: readonly MerchantDirectoryEntry[] = TEST_MERCHANTS.map(
  ({ privateKeyJwk: _privateKeyJwk, ...entry }) => entry,
);
