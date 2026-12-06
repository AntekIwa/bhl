// Spec-Conformance Suite: Kryptografia, budżet bajtów QR, kontrola ról/uprawnień na poziomie protokołu,
// oraz audyt wycieku danych wrażliwych (RODO + prywatność medyczna) na surowych bajtach ramki i HTTP.
// Źródło prawdy: docs/designs/mtarcza-offline-payments.md
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  BANK_TIER_LIMIT_GROSZE,
  BANK_TIER_MAX_TX_GROSZE,
  CA_PUBKEY_B64URL,
  DEMO_CITIZENS,
  DEMO_MERCHANTS,
  DEMO_MERCHANT_DIRECTORY,
  ErrorCode,
  GOSSIP_BATCH_MAX_RAW_BYTES,
  PayloadType,
  ProductCategory,
  QR_FRAME_MAX_RAW_BYTES,
  SOCIAL_TIER_LIMIT_GROSZE,
  buildSignaturePreimage,
  buildSyncUpload,
  clientParseRequest,
  clientProcessRequestAndSign,
  createSignedEnvelope,
  decodeQrFrame,
  encodeEnvelope,
  encodeQrFrame,
  envelopeFromB64Url,
  envelopeToB64Url,
  exportRawPubKey,
  fromBase64Url,
  generateDeviceKeyPair,
  openPaymentReceipt,
  pb,
  qrFrameRawSize,
  randomBytes,
  toBase64Url,
  toHex,
  verifyAndOpenEnvelope,
  type MerchantDirectoryResponse,
  type QrFrame,
} from "@mtarcza/core";
import { VirtualPhone, VirtualWorld, SPEC_STAFF_HEADERS } from "./helpers/world.js";

let world: VirtualWorld;

beforeEach(async () => {
  world = await VirtualWorld.create();
});

afterEach(async () => {
  await world.close();
});

/** Skanuje surowe bajty + tekst UTF-8 + Base64url pod kątem zakazanych fraz wrażliwych. */
function assertNoSensitiveLeak(rawBytes: Uint8Array, forbiddenStrings: string[], contextLabel: string): void {
  const utf8 = Buffer.from(rawBytes).toString("utf8");
  const latin1 = Buffer.from(rawBytes).toString("latin1");
  const hex = toHex(rawBytes);
  for (const secret of forbiddenStrings) {
    expect(utf8, `[${contextLabel}] wyciek UTF-8: ${secret}`).not.toContain(secret);
    expect(latin1, `[${contextLabel}] wyciek Latin1: ${secret}`).not.toContain(secret);
    const secretHex = Buffer.from(secret, "utf8").toString("hex");
    expect(hex, `[${contextLabel}] wyciek hex: ${secret}`).not.toContain(secretHex);
  }
}

describe("1. Niezmienniki kryptograficzne i separacja domenowa", () => {
  it("prefiks MTARCZA_V1: i PayloadType uniemożliwiają podmienienie typu koperty (cross-protocol replay)", async () => {
    const klos = await world.terminal(2);
    const payload = pb.GossipBatch.encode({ source_district: 1, wallet_records: [], rx_records: [] }).finish();
    const env = await createSignedEnvelope(
      PayloadType.PAYLOAD_GOSSIP_BATCH,
      klos.ctx.merchantId,
      null,
      payload,
      klos.ctx.privateKey,
    );

    const preimage = buildSignaturePreimage(PayloadType.PAYLOAD_GOSSIP_BATCH, payload);
    expect(Buffer.from(preimage.slice(0, 11)).toString("utf8")).toBe("MTARCZA_V1:");
    expect(preimage[11]).toBe(PayloadType.PAYLOAD_GOSSIP_BATCH);

    // Otwarcie jako inny PayloadType musi zwrócić MALFORMED_FRAME
    const wrongExpected = await verifyAndOpenEnvelope(env, PayloadType.PAYLOAD_PAYMENT_REQUEST, world.trust);
    expect(wrongExpected.ok).toBe(false);

    // Podmiana pola payload_type w samej kopercie bez ponownego podpisu -> INVALID_SIGNATURE
    const forgedType = { ...env, payload_type: PayloadType.PAYLOAD_PAYMENT_REQUEST };
    const verified = await verifyAndOpenEnvelope(forgedType, PayloadType.PAYLOAD_PAYMENT_REQUEST, world.trust);
    expect(verified).toEqual(expect.objectContaining({ ok: false, error: ErrorCode.INVALID_SIGNATURE }));
  });

  it("zmiana 1 bajtu w payload lub podpisie odrzuca każdy typ koperty", async () => {
    const klos = await world.terminal(2);
    const phone = await VirtualPhone.create("honest");
    await world.issue(phone);

    const req = await klos.createRequest(2500, ProductCategory.CATEGORY_FOOD, world.clockSec);
    const reqFrame = decodeQrFrame(req.qrText);
    const reqEnv = reqFrame.primary!;

    // 1-byte tamper payload
    const badPayload = new Uint8Array(reqEnv.payload!);
    badPayload[0] ^= 0xff;
    expect(
      await verifyAndOpenEnvelope({ ...reqEnv, payload: badPayload }, PayloadType.PAYLOAD_PAYMENT_REQUEST, world.trust),
    ).toEqual(expect.objectContaining({ ok: false, error: ErrorCode.INVALID_SIGNATURE }));

    // 1-byte tamper signature
    const badSig = new Uint8Array(reqEnv.signature!);
    badSig[badSig.length - 1] ^= 0x01;
    expect(
      await verifyAndOpenEnvelope({ ...reqEnv, signature: badSig }, PayloadType.PAYLOAD_PAYMENT_REQUEST, world.trust),
    ).toEqual(expect.objectContaining({ ok: false, error: ErrorCode.INVALID_SIGNATURE }));
  });

  it("CA pinning: fałszywy klucz CA (nawet z dołączonym signer_pubkey) zostaje odrzucony", async () => {
    const rogueCa = await generateDeviceKeyPair(false);
    const rogueCaRaw = await exportRawPubKey(rogueCa.publicKey);
    const device = await generateDeviceKeyPair(false);
    const deviceRaw = await exportRawPubKey(device.publicKey);

    const fakeCertPayload = pb.WalletCertificate.encode({
      wallet_id: randomBytes(16),
      client_pubkey: deviceRaw,
      max_total_grosze: BANK_TIER_LIMIT_GROSZE,
      max_tx_grosze: BANK_TIER_MAX_TX_GROSZE,
      valid_until_sec: world.clockSec + 86_400,
      tier: 1,
    }).finish();

    const fakeCert = await createSignedEnvelope(
      PayloadType.PAYLOAD_WALLET_CERT,
      0,
      rogueCaRaw, // próba podsunięcia własnego klucza CA
      fakeCertPayload,
      rogueCa.privateKey,
    );

    const res = await verifyAndOpenEnvelope(fakeCert, PayloadType.PAYLOAD_WALLET_CERT, world.trust);
    expect(res).toEqual(expect.objectContaining({ ok: false, error: ErrorCode.INVALID_SIGNATURE }));
  });

  it("twarde granice limitów: Tier 1 (80 PLN/tx, 300 PLN/portfel) i Tier 2 (bon socjalny 80 PLN)", async () => {
    const klos = await world.terminal(2);
    const bankPhone = await VirtualPhone.create("honest");
    await world.issue(bankPhone, 1);

    // Dokładnie 80,00 PLN (8000 gr) MUSI przejść
    const exactMax = await world.transact(bankPhone, 2, BANK_TIER_MAX_TX_GROSZE, ProductCategory.CATEGORY_FOOD);
    expect(exactMax.commit.ok).toBe(true);

    // 80,01 PLN (8001 gr) MUSI zostać odrzucone
    const reqOverTx = await klos.createRequest(
      BANK_TIER_MAX_TX_GROSZE + 1,
      ProductCategory.CATEGORY_FOOD,
      world.advance(10),
    );
    expect(await clientParseRequest(bankPhone.requireWallet(), reqOverTx.qrText, world.trust, world.clockSec)).toEqual(
      expect.objectContaining({ ok: false, error: ErrorCode.TX_LIMIT_EXCEEDED }),
    );

    // Tier 2 (bon socjalny 80 PLN): limit całkowity = SOCIAL_TIER_LIMIT_GROSZE (8000)
    const socialPhone = await VirtualPhone.create("client1");
    const socialWallet = await world.issue(socialPhone, 2);
    expect(socialWallet.tier).toBe(2);
    expect(socialWallet.maxTotalGrosze).toBe(SOCIAL_TIER_LIMIT_GROSZE);

    expect((await world.transact(socialPhone, 2, 5000, ProductCategory.CATEGORY_WATER)).commit.ok).toBe(true);
    const reqOverSocial = await klos.createRequest(3001, ProductCategory.CATEGORY_WATER, world.advance(10));
    expect(
      await clientParseRequest(socialPhone.requireWallet(), reqOverSocial.qrText, world.trust, world.clockSec),
    ).toEqual(expect.objectContaining({ ok: false, error: ErrorCode.WALLET_LIMIT_EXCEEDED }));
  });

  it("wygasła e-Recepta zostaje odrzucona kodem EXPIRED_CERTIFICATE według zegara apteki", async () => {
    const senior = await VirtualPhone.create("senior");
    await world.issue(senior);
    const rx = senior.requireWallet().prescriptions[0]!;
    const apteka = await world.terminal(1);

    // Ustawiamy zegar apteki dokładnie na moment wygaśnięcia e-Recepty (ale certyfikat portfela nadal ważny - sprawdzimy w terminalu)
    const req = await apteka.createRequest(0, ProductCategory.CATEGORY_PRESCRIPTION, world.clockSec);
    const prompt = await clientParseRequest(senior.requireWallet(), req.qrText, world.trust, world.clockSec);
    if (!prompt.ok) throw new Error(prompt.error);
    const signed = await clientProcessRequestAndSign(
      senior.requireWallet(),
      prompt.value,
      senior.client,
      { prescriptionId: rx.prescriptionId },
      world.clockSec * 1000,
    );

    // Przestawiamy zegar po wygaśnięciu recepty (ale też portfel wygaśnie po 7 dniach -> testujemy EXPIRED_CERTIFICATE)
    const expiredCommit = await apteka.verifyAndCommit(signed.qrText, world.trust, rx.validUntilSec + 1);
    expect(expiredCommit.ok).toBe(false);
    if (!expiredCommit.ok) {
      expect(expiredCommit.error).toBe(ErrorCode.EXPIRED_CERTIFICATE);
    }
  });

  it("skradziony lub zmodyfikowany paragon: zmiana kwoty lub kategorii po stronie klienta -> NONCE_MISMATCH", async () => {
    const klos = await world.terminal(2);
    const phone = await VirtualPhone.create("honest");
    await world.issue(phone);

    const req = await klos.createRequest(5000, ProductCategory.CATEGORY_FOOD, world.clockSec);
    const prompt = await clientParseRequest(phone.requireWallet(), req.qrText, world.trust, world.clockSec);
    if (!prompt.ok) throw new Error(prompt.error);

    // Złośliwy klient podmienia kwotę w prompt na 100 gr zamiast 5000 gr
    const tamperedPrompt = { ...prompt.value, amountGrosze: 100 };
    const signed = await clientProcessRequestAndSign(
      phone.requireWallet(),
      tamperedPrompt,
      phone.client,
      {},
      world.clockSec * 1000,
    );

    const commit = await klos.verifyAndCommit(signed.qrText, world.trust, world.clockSec);
    expect(commit.ok).toBe(false);
    if (!commit.ok) {
      expect(commit.error).toBe(ErrorCode.NONCE_MISMATCH);
    }
  });
});

describe("2. Kontrola uprawnień ról na poziomie protokołu (Apteka vs Sklep vs Centrala)", () => {
  it("sklep niebędący apteką (GROCERY/BAKERY/WATER_POINT) NIE może żądać realizacji e-Recepty (CATEGORY_PRESCRIPTION)", async () => {
    const grocery = await world.terminal(2); // Sklep Spożywczy Kłos (GROCERY)
    const senior = await VirtualPhone.create("senior");
    await world.issue(senior);

    // Złośliwy/błędny terminal sklepu spożywczego wystawia żądanie CATEGORY_PRESCRIPTION
    const rogueRxReq = await grocery.createRequest(0, ProductCategory.CATEGORY_PRESCRIPTION, world.clockSec);

    // Klient MUSI odrzucić żądanie e-Recepty z punktu, który w katalogu nie ma merchantType === "PHARMACY"
    const promptRes = await clientParseRequest(senior.requireWallet(), rogueRxReq.qrText, world.trust, world.clockSec);
    expect(
      promptRes.ok,
      "Sklep spożywczy (GROCERY) nie może żądać e-Recepty — drug_label może widzieć wyłącznie APTEKA",
    ).toBe(false);
  });

  it("sklep niebędący apteką NIE może zaakceptować ani wyeksponować drugLabel z podpiętego prescription_cert", async () => {
    const grocery = await world.terminal(2); // GROCERY
    const senior = await VirtualPhone.create("senior");
    await world.issue(senior);
    const rxId = senior.requireWallet().prescriptions[0]!.prescriptionId;

    const foodReq = await grocery.createRequest(2000, ProductCategory.CATEGORY_FOOD, world.clockSec);
    const prompt = await clientParseRequest(senior.requireWallet(), foodReq.qrText, world.trust, world.clockSec);
    if (!prompt.ok) throw new Error(prompt.error);

    // Złośliwy/błędny klient dokleja prescription_cert do zwykłego zakupu żywności w sklepie spożywczym
    const signed = await clientProcessRequestAndSign(
      senior.requireWallet(),
      prompt.value,
      senior.client,
      { prescriptionId: rxId },
      world.clockSec * 1000,
    );

    const commit = await grocery.verifyAndCommit(signed.qrText, world.trust, world.clockSec);
    if (commit.ok) {
      // Jeśli transakcja przeszła, sklep spożywczy absolutnie NIE może otrzymać drugLabel ani rejestrować recepty!
      expect(
        commit.drugLabel,
        "Sklep spożywczy otrzymał wrażliwe drugLabel z prescription_cert przy zwykłym zakupie żywności",
      ).toBeUndefined();
    }
  });

  it("Centrala odrzuca w POST /api/sync paragony z cumulative_spent_grosze przekraczającym limit certyfikatu", async () => {
    const klos = await world.terminal(2);
    const fraud = await VirtualPhone.create("fraud");
    await world.issue(fraud);

    // Oszust ręcznie konstruuje paragon z amount=5000 (<= max_tx 8000), ale cumulative_spent=35000 (> max_total 30000)
    const wallet = fraud.requireWallet();
    const forgedReceiptPayload = pb.PaymentReceipt.encode({
      wallet_cert: envelopeFromB64Url(wallet.walletCertEnvelopeB64Url),
      merchant_id: 2,
      merchant_nonce: randomBytes(8),
      amount_grosze: 5000,
      cumulative_spent_grosze: 35_000,
      category: ProductCategory.CATEGORY_FOOD,
      tx_seq: 1,
      prev_tx_hash: new Uint8Array(8),
      merchant_timestamp_sec: world.clockSec,
    }).finish();

    const forgedEnv = await createSignedEnvelope(
      PayloadType.PAYLOAD_PAYMENT_RECEIPT,
      0,
      fraud.client.publicKeyRaw,
      forgedReceiptPayload,
      fraud.client.privateKey,
    );
    const uploadBytes = await buildSyncUpload(klos.ctx, [envelopeToB64Url(forgedEnv)], [], []);
    const res = await world.postSyncRaw(Buffer.from(uploadBytes));
    expect(res.statusCode).toBe(200);
    const body = res.json<{ acceptedReceipts: number; invalidRejected: number }>();
    expect(body.acceptedReceipts, "Centrala nie może wypłacać za paragon z cumulative_spent > max_total").toBe(0);
    expect(body.invalidRejected).toBe(1);
  });
});

describe("3. Twardy budżet bajtów kodów QR (<= 650 B raw QrFrame, <= 400 B raw GossipBatch)", () => {
  async function saturateTerminalCrdt(merchantId: number): Promise<void> {
    // Napełniamy CRDT terminala wieloma portfelami (ponad 400 B), aby buildOutboundBatch wygenerował maksymalną paczkę ~400 B.
    for (let i = 1; i <= 12; i++) {
      const ph = await world.createExtraIssuedPhone(`sat-${merchantId}-${i}`);
      const t = await world.transact(ph, merchantId, 1000, ProductCategory.CATEGORY_WATER);
      expect(t.commit.ok).toBe(true);
    }
  }

  it("QR #1 przy nasyconym CRDT (10+ portfeli + e-Recepta): GossipBatch <= 400 B oraz QrFrame <= 650 B", async () => {
    const senior = await VirtualPhone.create("senior");
    await world.issue(senior);
    const rxId = senior.requireWallet().prescriptions[0]!.prescriptionId;
    await world.transact(senior, 1, 0, ProductCategory.CATEGORY_PRESCRIPTION, { prescriptionId: rxId });
    await saturateTerminalCrdt(1);

    const apteka = await world.terminal(1);
    const req = await apteka.createRequest(4500, ProductCategory.CATEGORY_MEDICINE, world.advance(10));
    const frame = decodeQrFrame(req.qrText);
    const gossipEnvBytes = encodeEnvelope(frame.gossip!);

    expect(gossipEnvBytes.length, "Podpisany GossipBatch przekroczył 400 B").toBeLessThanOrEqual(
      GOSSIP_BATCH_MAX_RAW_BYTES,
    );
    expect(req.frameRawBytes, "QR #1 QrFrame przekroczył 650 B").toBeLessThanOrEqual(QR_FRAME_MAX_RAW_BYTES);
    expect(req.qrText.length, "QR #1 Base64url przekroczył ~880 znaków").toBeLessThanOrEqual(880);
  });

  it("QR #2 zwykłej płatności przy nasyconym carried_gossip z ruchliwego sklepu: QrFrame <= 650 B raw", async () => {
    await saturateTerminalCrdt(2); // Sklep Kłos ma pełną paczkę Gossip (~380-400 B)

    const courier = await VirtualPhone.create("honest");
    await world.issue(courier);
    // Kurier robi zakupy w zatłoczonym Kłosie -> zabiera pełny Gossip (~380-400 B)
    const tx1 = await world.transact(courier, 2, 1500, ProductCategory.CATEGORY_FOOD);
    expect(tx1.commit.ok).toBe(true);
    expect(courier.requireWallet().carriedGossipB64Url).not.toBeNull();

    // Kurier idzie do Piekarni Róg i generuje QR #2 (PaymentReceipt + niesiony Gossip!)
    const tx2 = await world.transact(courier, 3, 2500, ProductCategory.CATEGORY_FOOD);
    expect(tx2.commit.ok).toBe(true);
    expect(
      tx2.receiptFrameRawBytes,
      `QR #2 zwykłej płatności z niesionym Gossipem ma ${tx2.receiptFrameRawBytes} B > limitu specyfikacji ${QR_FRAME_MAX_RAW_BYTES} B`,
    ).toBeLessThanOrEqual(QR_FRAME_MAX_RAW_BYTES);
  });

  it("QR #2 realizacji e-Recepty przy nasyconym carried_gossip: QrFrame <= 650 B raw", async () => {
    await saturateTerminalCrdt(2); // Kłos ma pełny Gossip (~380-400 B)

    const senior = await VirtualPhone.create("senior");
    await world.issue(senior);
    const rxId = senior.requireWallet().prescriptions[0]!.prescriptionId;

    // Senior najpierw kupuje chleb w zatłoczonym Kłosie -> zabiera pełny Gossip
    const tx1 = await world.transact(senior, 2, 1500, ProductCategory.CATEGORY_FOOD);
    expect(tx1.commit.ok).toBe(true);

    // Następnie Senior idzie do Apteki Centrum realizować darmową e-Receptę 0 PLN -> QR #2 z receipt + rx_cert + gossip
    const tx2 = await world.transact(senior, 1, 0, ProductCategory.CATEGORY_PRESCRIPTION, { prescriptionId: rxId });
    expect(tx2.commit.ok).toBe(true);
    expect(
      tx2.receiptFrameRawBytes,
      `QR #2 e-Recepty z niesionym Gossipem ma ${tx2.receiptFrameRawBytes} B > limitu specyfikacji ${QR_FRAME_MAX_RAW_BYTES} B`,
    ).toBeLessThanOrEqual(QR_FRAME_MAX_RAW_BYTES);
  });
});

describe("4. Audyt prywatności (RODO + dane medyczne) na drucie i w API Centrali", () => {
  it("zero wycieku PESEL, bankAccountId i displayName w QR #1, QR #2, WalletCertificate i GossipBatch", async () => {
    const senior = await VirtualPhone.create("senior");
    const honest = await VirtualPhone.create("honest");
    await world.issue(senior);
    await world.issue(honest);

    const sensitiveIdentity = [
      senior.citizen.peselHash,
      senior.citizen.bankAccountId,
      senior.citizen.displayName,
      honest.citizen.peselHash,
      honest.citizen.bankAccountId,
      honest.citizen.displayName,
    ];

    // Certyfikat portfela
    const certRaw = fromBase64Url(senior.requireWallet().walletCertEnvelopeB64Url);
    assertNoSensitiveLeak(certRaw, sensitiveIdentity, "WalletCertificate");

    // Zakup Seniora w Kłosie
    const tx1 = await world.transact(senior, 2, 3000, ProductCategory.CATEGORY_FOOD);
    assertNoSensitiveLeak(fromBase64Url(tx1.reqQrText.slice(4)), sensitiveIdentity, "QR #1 (Kłos)");
    assertNoSensitiveLeak(fromBase64Url(tx1.receiptQrText.slice(4)), sensitiveIdentity, "QR #2 (Kłos)");

    // Realizacja e-Recepty w Aptece Centrum
    const rxId = senior.requireWallet().prescriptions[0]!.prescriptionId;
    await world.transact(senior, 1, 0, ProductCategory.CATEGORY_PRESCRIPTION, { prescriptionId: rxId });

    // Kurier w Aptece Centrum zabiera Gossip -> sprawdzamy brak danych medycznych i tożsamościowych w GossipBatch!
    const courierTx1 = await world.transact(honest, 1, 2000, ProductCategory.CATEGORY_MEDICINE);
    const courierFrame1 = decodeQrFrame(courierTx1.reqQrText);
    const gossipBytes = encodeEnvelope(courierFrame1.gossip!);

    assertNoSensitiveLeak(
      gossipBytes,
      [...sensitiveIdentity, "Insulina", "100 j.m.", "RX-INS-2026-001"],
      "GossipBatch po realizacji e-Recepty",
    );

    // Kurier w Sklepie Spożywczym przekazuje Gossip dalej -> sklep spożywczy nie dostaje żadnej nazwy leku
    const courierTx2 = await world.transact(honest, 2, 1500, ProductCategory.CATEGORY_FOOD);
    assertNoSensitiveLeak(
      fromBase64Url(courierTx2.receiptQrText.slice(4)),
      [...sensitiveIdentity, "Insulina", "100 j.m.", "RX-INS-2026-001"],
      "QR #2 kuriera w sklepie spożywczym",
    );
  });

  it("GET /api/merchants/directory nie wycieka żadnych kluczy prywatnych ani danych obywateli", async () => {
    for (const m of DEMO_MERCHANTS) {
      await world.terminal(m.merchantId);
    }
    const res = await world.app.inject({ method: "GET", url: "/api/merchants/directory" });
    expect(res.statusCode).toBe(200);
    const raw = res.body;
    const body = res.json<MerchantDirectoryResponse>();
    expect(body.caPubkeyB64Url).toBe(CA_PUBKEY_B64URL);
    expect(body.merchants).toHaveLength(DEMO_MERCHANTS.length);

    expect(raw).not.toContain("privateKeyJwk");
    expect(raw).not.toContain('"d":');
    for (const c of DEMO_CITIZENS) {
      expect(raw).not.toContain(c.peselHash);
      expect(raw).not.toContain(c.bankAccountId);
    }
  });

  it("GET /api/dashboard/telemetry po klonie e-Recepty i forku nie wycieka peselHash ani nazwy leku (i wymaga tokenu sztabu)", async () => {
    const unauth = await world.app.inject({ method: "GET", url: "/api/dashboard/telemetry" });
    expect(unauth.statusCode).toBe(401);

    const senior = await VirtualPhone.create("senior");
    await world.issue(senior);
    const rxId = senior.requireWallet().prescriptions[0]!.prescriptionId;
    senior.takeSnapshot();

    // Klon e-Recepty bez kuriera (Apteka Centrum + Apteka Wola)
    await world.transact(senior, 1, 0, ProductCategory.CATEGORY_PRESCRIPTION, { prescriptionId: rxId });
    senior.rollback();
    await world.transact(senior, 4, 0, ProductCategory.CATEGORY_PRESCRIPTION, { prescriptionId: rxId });

    await world.syncAllTerminals();
    const res = await world.app.inject({
      method: "GET",
      url: "/api/dashboard/telemetry",
      headers: SPEC_STAFF_HEADERS,
    });
    expect(res.statusCode).toBe(200);

    expect(res.body, "Wyciek peselHash w telemetrii").not.toContain(senior.citizen.peselHash);
    expect(res.body, "Wyciek drugLabel (Insulina) w telemetrii Sztabu").not.toContain("Insulina");
    expect(res.body, "Wyciek prescriptionId w telemetrii Sztabu").not.toContain(rxId);
  });

  it("openPaymentReceipt weryfikuje pełny łańcuch podpisów i zwraca spójne pola bez wycieku", async () => {
    const honest = await VirtualPhone.create("honest");
    await world.issue(honest);
    const tx = await world.transact(honest, 2, 4200, ProductCategory.CATEGORY_FOOD);
    const frame: QrFrame = decodeQrFrame(tx.receiptQrText);
    const opened = await openPaymentReceipt(frame.primary!, world.trust, world.clockSec);
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(opened.value.amountGrosze).toBe(4200);
    expect(opened.value.cumulativeSpentGrosze).toBe(4200);
    expect(opened.value.txSeq).toBe(1);
    expect(opened.value.walletId).toBe(honest.requireWallet().walletId);
    expect(qrFrameRawSize(frame)).toBe(tx.receiptFrameRawBytes);
  });
});
