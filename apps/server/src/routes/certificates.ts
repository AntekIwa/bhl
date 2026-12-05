// POST /api/certificates/issue i /revoke — 7-dniowy certyfikat jednego głównego telefonu na PESEL.
import type { FastifyInstance } from "fastify";
import {
  DEFAULT_LEASE_SECONDS,
  DEMO_CITIZENS,
  ErrorCode,
  RAW_PUBKEY_BYTES,
  TIER_SOCIAL,
  WALLET_ID_BYTES,
  computeWalletIdShort,
  fromBase64Url,
  importRawPubKey,
  randomBytes,
  toHex,
  type IssueCertRequest,
  type IssueCertResponse,
  type RevokeCertRequest,
  type RevokeCertResponse,
} from "@mtarcza/core";
import { inTransaction } from "../db/schema.js";
import { signPrescription, signWalletCertificate } from "../crypto/ca.js";
import { errorBody, type AppContext } from "../context.js";

interface LeaseRow {
  wallet_id: string;
  device_pubkey_b64: string;
  valid_until_sec: number;
}

interface CitizenRow {
  pesel_hash: string;
  tier: number;
}

const isNonEmptyString = (v: unknown): v is string => typeof v === "string" && v.length > 0;

export function registerCertificateRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { db } = ctx;
  const findCitizen = db.prepare("SELECT pesel_hash, tier FROM citizens WHERE pesel_hash = ?");
  const findActiveLease = db.prepare(
    "SELECT wallet_id, device_pubkey_b64, valid_until_sec FROM active_leases WHERE pesel_hash = ? AND revoked_at_sec IS NULL",
  );
  const revokeLease = db.prepare("UPDATE active_leases SET revoked_at_sec = ? WHERE wallet_id = ? AND revoked_at_sec IS NULL");
  const insertLease = db.prepare(
    `INSERT INTO active_leases (wallet_id, wallet_id_short, pesel_hash, device_pubkey_b64, valid_until_sec, revoked_at_sec)
     VALUES (?, ?, ?, ?, ?, NULL)`,
  );
  const revokeByOwner = db.prepare(
    "UPDATE active_leases SET revoked_at_sec = ? WHERE wallet_id = ? AND pesel_hash = ? AND revoked_at_sec IS NULL",
  );

  /** Aktywny = nieunieważniony i niewygasły na innym urządzeniu -> konflikt dzierżawy. */
  const conflicts = (lease: LeaseRow | undefined, pubkeyB64: string, now: number) =>
    lease !== undefined && lease.valid_until_sec > now && lease.device_pubkey_b64 !== pubkeyB64;

  app.post<{ Body: IssueCertRequest }>("/api/certificates/issue", async (req, reply) => {
    const { peselHash, clientPubkeyB64Url, tier } = req.body ?? ({} as IssueCertRequest);
    if (!isNonEmptyString(peselHash) || !isNonEmptyString(clientPubkeyB64Url)) {
      return reply.code(400).send(errorBody("BAD_REQUEST", "Wymagane pola: peselHash, clientPubkeyB64Url"));
    }

    const citizen = findCitizen.get(peselHash) as CitizenRow | undefined;
    if (!citizen) {
      return reply.code(404).send(errorBody("CITIZEN_UNKNOWN", "Nieznany obywatel (peselHash)"));
    }

    let clientPubkey: Uint8Array;
    try {
      clientPubkey = fromBase64Url(clientPubkeyB64Url);
      if (clientPubkey.length !== RAW_PUBKEY_BYTES) throw new Error("length");
      await importRawPubKey(clientPubkey); // odrzuca punkty spoza krzywej P-256
    } catch {
      return reply.code(400).send(errorBody("INVALID_PUBKEY", "clientPubkeyB64Url musi być 65 B raw P-256"));
    }

    const now = ctx.now();
    if (conflicts(findActiveLease.get(peselHash) as LeaseRow | undefined, clientPubkeyB64Url, now)) {
      return reply
        .code(409)
        .send(errorBody(ErrorCode.ACTIVE_LEASE_CONFLICT, "Aktywny certyfikat na innym urządzeniu — najpierw go zwróć"));
    }

    // Tier z bazy Centrali (weryfikacja bankowa); klient może jedynie zejść do bonu socjalnego.
    const effectiveTier = tier === TIER_SOCIAL ? TIER_SOCIAL : citizen.tier;
    const walletId = randomBytes(WALLET_ID_BYTES);
    const walletIdHex = toHex(walletId);
    const walletIdShortHex = toHex(await computeWalletIdShort(walletId));
    const validUntilSec = now + DEFAULT_LEASE_SECONDS;

    const walletCertEnvelopeB64Url = await signWalletCertificate(ctx.ca, {
      walletId,
      clientPubkey,
      tier: effectiveTier,
      validUntilSec,
    });
    const seedCitizen = DEMO_CITIZENS.find((c) => c.peselHash === peselHash);
    const prescriptionsB64Url = await Promise.all(
      (seedCitizen?.prescriptions ?? []).map((rx) => signPrescription(ctx.ca, rx, now)),
    );

    // Ponowne sprawdzenie w transakcji: między await-ami mogło przyjść równoległe żądanie.
    const conflict = inTransaction(db, () => {
      const lease = findActiveLease.get(peselHash) as LeaseRow | undefined;
      if (conflicts(lease, clientPubkeyB64Url, now)) return true;
      // Odnowienie na tym samym telefonie albo wygasły certyfikat: stary wiersz zostaje (unieważniony).
      if (lease) revokeLease.run(now, lease.wallet_id);
      insertLease.run(walletIdHex, walletIdShortHex, peselHash, clientPubkeyB64Url, validUntilSec);
      return false;
    });
    if (conflict) {
      return reply
        .code(409)
        .send(errorBody(ErrorCode.ACTIVE_LEASE_CONFLICT, "Aktywny certyfikat na innym urządzeniu — najpierw go zwróć"));
    }

    const response: IssueCertResponse = {
      walletId: walletIdHex,
      walletCertEnvelopeB64Url,
      validUntilSec,
      prescriptionsB64Url,
    };
    return response;
  });

  app.post<{ Body: RevokeCertRequest }>("/api/certificates/revoke", async (req, reply) => {
    const { peselHash, walletId } = req.body ?? ({} as RevokeCertRequest);
    if (!isNonEmptyString(peselHash) || !isNonEmptyString(walletId)) {
      return reply.code(400).send(errorBody("BAD_REQUEST", "Wymagane pola: peselHash, walletId"));
    }
    const now = ctx.now();
    // Wiersz NIE jest usuwany: mapowanie wallet_id -> PESEL potrzebne dla paragonów synchronizowanych później.
    const { changes } = revokeByOwner.run(now, walletId, peselHash);
    const response: RevokeCertResponse = { revoked: Number(changes) > 0, revokedAtSec: now };
    return response;
  });
}
