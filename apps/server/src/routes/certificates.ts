// POST /api/certificates/issue i /revoke — 7-dniowy certyfikat jednego głównego telefonu na PESEL.
import type { FastifyInstance, FastifyReply } from "fastify";
import {
  DEFAULT_LEASE_SECONDS,
  DEMO_CITIZENS,
  ErrorCode,
  MAX_DEVICES_WITH_VALID_CERT,
  RAW_PUBKEY_BYTES,
  TIER_SOCIAL,
  WALLET_ID_BYTES,
  computeWalletIdShort,
  fromBase64Url,
  fromHex,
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
  const revokeLease = db.prepare(
    "UPDATE active_leases SET revoked_at_sec = ? WHERE wallet_id = ? AND revoked_at_sec IS NULL",
  );
  const insertLease = db.prepare(
    `INSERT INTO active_leases (wallet_id, wallet_id_short, pesel_hash, device_pubkey_b64, valid_until_sec, revoked_at_sec)
     VALUES (?, ?, ?, ?, ?, NULL)`,
  );
  const revokeByOwner = db.prepare(
    "UPDATE active_leases SET revoked_at_sec = ? WHERE wallet_id = ? AND pesel_hash = ? AND revoked_at_sec IS NULL",
  );
  // Portfel tego urządzenia wciąż ważny offline (także unieważniony) — odnowienie używa go ponownie,
  // zamiast tworzyć nowy z pełnym limitem (stary certyfikat nadal działa w terminalach bez sieci).
  const findReusableLease = db.prepare(
    `SELECT wallet_id FROM active_leases
     WHERE pesel_hash = ? AND device_pubkey_b64 = ? AND valid_until_sec > ?
     ORDER BY valid_until_sec DESC LIMIT 1`,
  );
  const extendLease = db.prepare(
    "UPDATE active_leases SET valid_until_sec = ?, revoked_at_sec = NULL WHERE wallet_id = ?",
  );

  // Urządzenia z certyfikatem wciąż ważnym offline — także unieważnionym, bo terminale bez sieci o tym nie wiedzą.
  const validDevices = db.prepare(
    `SELECT device_pubkey_b64, MAX(valid_until_sec) AS valid_until_sec FROM active_leases
     WHERE pesel_hash = ? AND valid_until_sec > ? GROUP BY device_pubkey_b64`,
  );

  /** Aktywny = nieunieważniony i niewygasły na innym urządzeniu -> konflikt dzierżawy. */
  const conflicts = (lease: LeaseRow | undefined, pubkeyB64: string, now: number) =>
    lease !== undefined && lease.valid_until_sec > now && lease.device_pubkey_b64 !== pubkeyB64;

  /**
   * Limit zmian telefonu: jeśli wydanie dla NOWEGO urządzenia przekroczyłoby MAX_DEVICES_WITH_VALID_CERT,
   * zwraca chwilę (s Unix), w której zwolni się miejsce (wygaśnie najwcześniej kończący się certyfikat innego
   * urządzenia); inaczej null. Odnowienie na tym samym urządzeniu nie jest zmianą telefonu.
   */
  const handoverBlockedUntil = (peselHash: string, pubkeyB64: string, now: number): number | null => {
    const rows = validDevices.all(peselHash, now) as unknown as Array<{
      device_pubkey_b64: string;
      valid_until_sec: number;
    }>;
    if (rows.some((r) => r.device_pubkey_b64 === pubkeyB64)) return null;
    if (rows.length + 1 <= MAX_DEVICES_WITH_VALID_CERT) return null;
    return Math.min(...rows.map((r) => Number(r.valid_until_sec)));
  };

  const handoverLimitReply = (reply: FastifyReply, retryAtSec: number, now: number) =>
    reply
      .code(429)
      .header("retry-after", String(Math.max(1, retryAtSec - now)))
      .send({
        ...errorBody(
          ErrorCode.HANDOVER_LIMIT_EXCEEDED,
          "Limit zmian telefonu wyczerpany: poprzedni certyfikat jest wciąż ważny offline. Spróbuj po jego wygaśnięciu.",
        ),
        retryAtSec,
      });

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
    const blockedUntil = handoverBlockedUntil(peselHash, clientPubkeyB64Url, now);
    if (blockedUntil !== null) return handoverLimitReply(reply, blockedUntil, now);

    // Tier z bazy Centrali (weryfikacja bankowa); klient może jedynie zejść do bonu socjalnego.
    const effectiveTier = tier === TIER_SOCIAL ? TIER_SOCIAL : citizen.tier;
    // Ten sam telefon z wciąż ważnym portfelem dostaje TEN SAM wallet_id (przedłużona ważność, bez nowego limitu):
    // wydatki ze starego i nowego certyfikatu trafiają do jednego łańcucha tx_seq, więc podwójne wydanie = fork.
    // Nowy portfel z pełnym limitem powstaje dopiero, gdy wszystkie certyfikaty tego telefonu wygasły.
    const reusable = findReusableLease.get(peselHash, clientPubkeyB64Url, now) as { wallet_id: string } | undefined;
    const walletIdHex = reusable?.wallet_id ?? toHex(randomBytes(WALLET_ID_BYTES));
    const walletId = fromHex(walletIdHex);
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
    const outcome = inTransaction(db, (): { kind: "ok" | "conflict" } | { kind: "handover"; until: number } => {
      const lease = findActiveLease.get(peselHash) as LeaseRow | undefined;
      if (conflicts(lease, clientPubkeyB64Url, now)) return { kind: "conflict" };
      const until = handoverBlockedUntil(peselHash, clientPubkeyB64Url, now);
      if (until !== null) return { kind: "handover", until };
      // Równoległe żądanie tego samego telefonu zdążyło utworzyć portfel: nie twórz drugiego.
      const current = findReusableLease.get(peselHash, clientPubkeyB64Url, now) as { wallet_id: string } | undefined;
      if ((current?.wallet_id ?? null) !== (reusable?.wallet_id ?? null)) return { kind: "conflict" };
      // Inny aktywny wiersz (np. wygasły na tym telefonie) zostaje jako unieważniony — mapowanie wallet_id -> PESEL.
      if (lease && lease.wallet_id !== walletIdHex) revokeLease.run(now, lease.wallet_id);
      if (reusable) extendLease.run(validUntilSec, walletIdHex);
      else insertLease.run(walletIdHex, walletIdShortHex, peselHash, clientPubkeyB64Url, validUntilSec);
      return { kind: "ok" };
    });
    if (outcome.kind === "handover") return handoverLimitReply(reply, outcome.until, now);
    if (outcome.kind === "conflict") {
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
