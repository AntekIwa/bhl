// Urząd certyfikacji Centrali (moduł 17): trwały klucz CA, seed obywateli demo,
// podpisywanie WalletCertificate i PrescriptionCertificate.
import type { DatabaseSync } from "node:sqlite";
import {
  BANK_TIER_LIMIT_GROSZE,
  BANK_TIER_MAX_TX_GROSZE,
  CA_PUBKEY_B64URL,
  CA_SIGNER_ID,
  DEMO_CA_KEY_JWK,
  DEMO_CITIZENS,
  PRESCRIPTION_VALID_SECONDS,
  PayloadType,
  SOCIAL_TIER_LIMIT_GROSZE,
  SOCIAL_TIER_MAX_TX_GROSZE,
  TIER_SOCIAL,
  createSignedEnvelope,
  envelopeToB64Url,
  exportRawPubKey,
  fromBase64Url,
  importJwkKeyPair,
  pb,
  toBase64Url,
  type DemoPrescriptionSeed,
  type PrivateJwk,
} from "@mtarcza/core";

export interface CertificateAuthority {
  privateKey: CryptoKey;
  /** 65 B raw klucza publicznego CA (zgodny z przypiętym CA_PUBKEY_B64URL). */
  publicKeyB64Url: string;
}

const CA_KEY_NAME = "ca";

/**
 * Wczytuje klucz CA z `system_keys`; przy pierwszym starcie zapisuje deterministyczny klucz demo z seed.ts.
 * Odmawia startu, jeśli klucz w bazie nie zgadza się z kluczem przypiętym w PWA (klienci by go odrzucili).
 */
export async function loadCertificateAuthority(db: DatabaseSync): Promise<CertificateAuthority> {
  const row = db.prepare("SELECT jwk_json FROM system_keys WHERE key_name = ?").get(CA_KEY_NAME) as
    | { jwk_json: string }
    | undefined;
  if (!row) {
    db.prepare("INSERT INTO system_keys (key_name, jwk_json) VALUES (?, ?)").run(
      CA_KEY_NAME,
      JSON.stringify(DEMO_CA_KEY_JWK),
    );
  }
  const jwk = (row ? JSON.parse(row.jwk_json) : DEMO_CA_KEY_JWK) as PrivateJwk;
  const keyPair = await importJwkKeyPair(jwk);
  const publicKeyB64Url = toBase64Url(await exportRawPubKey(keyPair.publicKey));
  if (publicKeyB64Url !== CA_PUBKEY_B64URL) {
    throw new Error("Klucz CA w bazie nie odpowiada kluczowi przypiętemu w @mtarcza/core (CA_PUBKEY_B64URL)");
  }
  return { privateKey: keyPair.privateKey, publicKeyB64Url };
}

/** Obywatele demo (INSERT OR IGNORE — bezpieczne przy każdym starcie). */
export function seedCitizens(db: DatabaseSync): void {
  const stmt = db.prepare(
    "INSERT OR IGNORE INTO citizens (pesel_hash, display_name, bank_account_id, tier) VALUES (?, ?, ?, ?)",
  );
  for (const c of DEMO_CITIZENS) stmt.run(c.peselHash, c.displayName, c.bankAccountId, c.tier);
}

export function tierLimits(tier: number): { maxTotalGrosze: number; maxTxGrosze: number } {
  return tier === TIER_SOCIAL
    ? { maxTotalGrosze: SOCIAL_TIER_LIMIT_GROSZE, maxTxGrosze: SOCIAL_TIER_MAX_TX_GROSZE }
    : { maxTotalGrosze: BANK_TIER_LIMIT_GROSZE, maxTxGrosze: BANK_TIER_MAX_TX_GROSZE };
}

/** SignedEnvelope(PAYLOAD_WALLET_CERT) w Base64url. */
export async function signWalletCertificate(
  ca: CertificateAuthority,
  cert: {
    walletId: Uint8Array;
    clientPubkey: Uint8Array;
    tier: number;
    validUntilSec: number;
  },
): Promise<string> {
  const { maxTotalGrosze, maxTxGrosze } = tierLimits(cert.tier);
  const payload = pb.WalletCertificate.encode({
    wallet_id: cert.walletId,
    client_pubkey: cert.clientPubkey,
    max_total_grosze: maxTotalGrosze,
    max_tx_grosze: maxTxGrosze,
    valid_until_sec: cert.validUntilSec,
    tier: cert.tier,
  }).finish();
  const env = await createSignedEnvelope(PayloadType.PAYLOAD_WALLET_CERT, CA_SIGNER_ID, null, payload, ca.privateKey);
  return envelopeToB64Url(env);
}

/** SignedEnvelope(PAYLOAD_RX_CERT) w Base64url — sól z seeda, więc rx_nullifier jest stały między wydaniami. */
export async function signPrescription(
  ca: CertificateAuthority,
  rx: DemoPrescriptionSeed,
  nowSec: number,
): Promise<string> {
  const payload = pb.PrescriptionCertificate.encode({
    prescription_id: rx.prescriptionId,
    salt: fromBase64Url(rx.saltB64Url),
    drug_label: rx.drugLabel,
    valid_until_sec: nowSec + PRESCRIPTION_VALID_SECONDS,
  }).finish();
  const env = await createSignedEnvelope(PayloadType.PAYLOAD_RX_CERT, CA_SIGNER_ID, null, payload, ca.privateKey);
  return envelopeToB64Url(env);
}
