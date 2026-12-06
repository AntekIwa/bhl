import { describe, expect, it } from "vitest";
import {
  BANK_TIER_LIMIT_GROSZE,
  BANK_TIER_MAX_TX_GROSZE,
  CA_PUBKEY_B64URL,
  DEMO_CA_KEY_JWK,
  DEMO_CITIZENS,
  ErrorCode,
  GOSSIP_BATCH_MAX_RAW_BYTES,
  PayloadType,
  ProductCategory,
  QR_FRAME_MAX_RAW_BYTES,
  buildSyncUpload,
  buildTrustAnchors,
  clientCancelPending,
  clientParseRequest,
  clientProcessRequestAndSign,
  createClientWalletState,
  createSignedEnvelope,
  createTerminalState,
  decodeQrFrame,
  encodeEnvelope,
  envelopeFromB64Url,
  envelopeToB64Url,
  exportRawPubKey,
  flowCountsToEdges,
  fromBase64Url,
  generateDeviceKeyPair,
  importJwkKeyPair,
  merchantCreateRequest,
  merchantVerifyAndCommit,
  openPaymentReceipt,
  openSyncUpload,
  pb,
  randomBytes,
} from "../src/index.js";
import { TEST_MERCHANTS, TEST_MERCHANT_DIRECTORY } from "./fixtures.js";
import type { ClientContext, ClientWalletState, IssueCertResponse, MerchantContext } from "../src/index.js";

const NOW_SEC = 1_796_500_000;
const NOW_MS = NOW_SEC * 1000;

async function setupMerchant(merchantId: number): Promise<MerchantContext> {
  const m = TEST_MERCHANTS.find((x) => x.merchantId === merchantId)!;
  const { privateKey } = await importJwkKeyPair(m.privateKeyJwk);
  return { merchantId: m.merchantId, districtId: m.districtId, privateKey };
}

async function issueWalletForProfile(
  profileId: "senior" | "honest" | "fraud",
  validUntilSec = NOW_SEC + 7 * 24 * 3600,
): Promise<{ wallet: ClientWalletState; client: ClientContext; issued: IssueCertResponse }> {
  const trust = await buildTrustAnchors(CA_PUBKEY_B64URL, TEST_MERCHANT_DIRECTORY);
  const caKeys = await importJwkKeyPair(DEMO_CA_KEY_JWK);
  const kp = await generateDeviceKeyPair(false);
  const pubRaw = await exportRawPubKey(kp.publicKey);
  const client: ClientContext = { privateKey: kp.privateKey, publicKeyRaw: pubRaw };
  const citizen = DEMO_CITIZENS.find((c) => c.profileId === profileId)!;

  const walletId = randomBytes(16);
  const certBytes = pb.WalletCertificate.encode({
    wallet_id: walletId,
    client_pubkey: pubRaw,
    max_total_grosze: BANK_TIER_LIMIT_GROSZE,
    max_tx_grosze: BANK_TIER_MAX_TX_GROSZE,
    valid_until_sec: validUntilSec,
    tier: citizen.tier,
  }).finish();
  const certEnv = await createSignedEnvelope(PayloadType.PAYLOAD_WALLET_CERT, 0, null, certBytes, caKeys.privateKey);

  const prescriptionsB64Url: string[] = [];
  for (const rx of citizen.prescriptions) {
    const rxBytes = pb.PrescriptionCertificate.encode({
      prescription_id: rx.prescriptionId,
      salt: fromBase64Url(rx.saltB64Url),
      drug_label: rx.drugLabel,
      valid_until_sec: NOW_SEC + 30 * 24 * 3600,
    }).finish();
    const rxEnv = await createSignedEnvelope(PayloadType.PAYLOAD_RX_CERT, 0, null, rxBytes, caKeys.privateKey);
    prescriptionsB64Url.push(envelopeToB64Url(rxEnv));
  }

  const issued: IssueCertResponse = {
    walletId: Buffer.from(walletId).toString("hex"),
    walletCertEnvelopeB64Url: envelopeToB64Url(certEnv),
    validUntilSec,
    prescriptionsB64Url,
  };

  const res = await createClientWalletState(profileId, issued, client, trust);
  if (!res.ok) throw new Error(`Failed to issue test wallet: ${res.error}`);
  return { wallet: res.value, client, issued };
}

describe("Handshake 2 QR (CUJ 1–4 i błędy protokołu)", () => {
  it("CUJ 1: zakup 45 PLN offline w dwóch rozłącznych sklepach (90 PLN łącznie), limity rozmiaru QR <= 650 B", async () => {
    const trust = await buildTrustAnchors(CA_PUBKEY_B64URL, TEST_MERCHANT_DIRECTORY);
    const klosCtx = await setupMerchant(2); // Sklep Spożywczy Kłos (Mokotów)
    const rógCtx = await setupMerchant(3); // Piekarnia Róg (Mokotów)
    let klosState = createTerminalState(2, 1);
    let rógState = createTerminalState(3, 1);

    const { wallet: w0, client } = await issueWalletForProfile("honest");

    // Zakup #1: 45 PLN w Kłosie
    const req1 = await merchantCreateRequest(
      klosCtx,
      klosState,
      { amountGrosze: 4500, category: ProductCategory.CATEGORY_FOOD },
      NOW_SEC,
      NOW_MS,
    );
    klosState = req1.nextState;
    expect(req1.frameRawBytes).toBeLessThanOrEqual(QR_FRAME_MAX_RAW_BYTES);

    const prompt1 = await clientParseRequest(w0, req1.qrText, trust, NOW_SEC + 1);
    expect(prompt1.ok).toBe(true);
    if (!prompt1.ok) return;
    expect(prompt1.value.merchantName).toBe("Sklep Spożywczy Kłos");
    expect(prompt1.value.amountGrosze).toBe(4500);

    const signed1 = await clientProcessRequestAndSign(w0, prompt1.value, client, {}, NOW_MS + 1000);
    expect(signed1.frameRawBytes).toBeLessThanOrEqual(QR_FRAME_MAX_RAW_BYTES);
    const w1 = signed1.nextWallet;
    expect(w1.txSeq).toBe(1);
    expect(w1.cumulativeSpentGrosze).toBe(4500);

    const commit1 = await merchantVerifyAndCommit(
      klosCtx,
      klosState,
      signed1.qrText,
      trust,
      NOW_SEC + 2,
      NOW_MS + 2000,
    );
    expect(commit1.ok).toBe(true);
    if (!commit1.ok) return;
    klosState = commit1.nextState;
    expect(commit1.logEntry.status).toBe("ACCEPTED");
    expect(commit1.amountGrosze).toBe(4500);

    // Zakup #2: kolejne 45 PLN w Piekarni Róg (bez kontaktu między sklepami poza tym klientem)
    const req2 = await merchantCreateRequest(
      rógCtx,
      rógState,
      { amountGrosze: 4500, category: ProductCategory.CATEGORY_FOOD },
      NOW_SEC + 60,
      NOW_MS + 60_000,
    );
    rógState = req2.nextState;
    const prompt2 = await clientParseRequest(w1, req2.qrText, trust, NOW_SEC + 61);
    expect(prompt2.ok).toBe(true);
    if (!prompt2.ok) return;

    const signed2 = await clientProcessRequestAndSign(w1, prompt2.value, client, {}, NOW_MS + 61_000);
    expect(signed2.frameRawBytes).toBeLessThanOrEqual(QR_FRAME_MAX_RAW_BYTES);

    const commit2 = await merchantVerifyAndCommit(
      rógCtx,
      rógState,
      signed2.qrText,
      trust,
      NOW_SEC + 62,
      NOW_MS + 62_000,
    );
    expect(commit2.ok).toBe(true);
    if (!commit2.ok) return;
    expect(commit2.nextState.crdt.wallets.find((w) => w.walletIdShortHex === w1.walletIdShortHex)?.totalSpent).toBe(
      9000,
    );
  });

  it("CUJ 2: darmowa e-Recepta 0 PLN w Aptece Centrum + blokada klonu przez Gossip w Aptece Wola bez wycieku drug_label", async () => {
    const trust = await buildTrustAnchors(CA_PUBKEY_B64URL, TEST_MERCHANT_DIRECTORY);
    const aptekaCentrum = await setupMerchant(1); // district 1 (Mokotów)
    const aptekaWola = await setupMerchant(4); // district 2 (Wola)
    let centrumState = createTerminalState(1, 1);
    let wolaState = createTerminalState(4, 2);

    const { wallet: seniorInit, client: seniorClient } = await issueWalletForProfile("senior");
    const { wallet: honestInit, client: honestClient } = await issueWalletForProfile("honest");

    // 1. Oszust/Senior robi snapshot przed realizacją e-Recepty
    const seniorSnapshot: ClientWalletState = structuredClone(seniorInit);

    // 2. Realizacja Insuliny 0 PLN w Aptece Centrum
    const rxReq1 = await merchantCreateRequest(
      aptekaCentrum,
      centrumState,
      { amountGrosze: 0, category: ProductCategory.CATEGORY_PRESCRIPTION },
      NOW_SEC,
      NOW_MS,
    );
    centrumState = rxReq1.nextState;
    const rxPrompt1 = await clientParseRequest(seniorInit, rxReq1.qrText, trust, NOW_SEC + 1);
    expect(rxPrompt1.ok).toBe(true);
    if (!rxPrompt1.ok) return;

    const rxSign1 = await clientProcessRequestAndSign(
      seniorInit,
      rxPrompt1.value,
      seniorClient,
      { prescriptionId: "RX-INS-2026-001" },
      NOW_MS + 1000,
    );
    expect(rxSign1.frameRawBytes).toBeLessThanOrEqual(QR_FRAME_MAX_RAW_BYTES);

    const rxCommit1 = await merchantVerifyAndCommit(
      aptekaCentrum,
      centrumState,
      rxSign1.qrText,
      trust,
      NOW_SEC + 2,
      NOW_MS + 2000,
    );
    expect(rxCommit1.ok).toBe(true);
    if (!rxCommit1.ok) return;
    centrumState = rxCommit1.nextState;
    expect(rxCommit1.drugLabel).toBe("Insulina 100 j.m.");

    // 3. Uczciwy klient robi zakupy w Aptece Centrum (zabiera GossipBatch bez nazwy leku!)
    const hReq1 = await merchantCreateRequest(
      aptekaCentrum,
      centrumState,
      { amountGrosze: 2000, category: ProductCategory.CATEGORY_MEDICINE },
      NOW_SEC + 30,
      NOW_MS + 30_000,
    );
    centrumState = hReq1.nextState;
    expect(hReq1.frameRawBytes).toBeLessThanOrEqual(QR_FRAME_MAX_RAW_BYTES);

    // Weryfikujemy brak wycieku drug_label lub PESEL w GossipBatch!
    const hFrame1 = decodeQrFrame(hReq1.qrText);
    const gossipEnvBytes = encodeEnvelope(hFrame1.gossip!);
    expect(gossipEnvBytes.length).toBeLessThanOrEqual(GOSSIP_BATCH_MAX_RAW_BYTES);
    expect(Buffer.from(gossipEnvBytes).toString("utf8")).not.toContain("Insulina");
    expect(Buffer.from(gossipEnvBytes).toString("utf8")).not.toContain("RX-INS-2026-001");

    const hPrompt1 = await clientParseRequest(honestInit, hReq1.qrText, trust, NOW_SEC + 31);
    if (!hPrompt1.ok) throw new Error(hPrompt1.error);
    const hSign1 = await clientProcessRequestAndSign(honestInit, hPrompt1.value, honestClient, {}, NOW_MS + 31_000);
    await merchantVerifyAndCommit(aptekaCentrum, centrumState, hSign1.qrText, trust, NOW_SEC + 32, NOW_MS + 32_000);
    const honestAtWola = hSign1.nextWallet;

    // 4. Uczciwy klient idzie do Apteki Wola (Mokotów -> Wola) — przenosi rx_nullifier + 1-skokowy flow!
    const hReq2 = await merchantCreateRequest(
      aptekaWola,
      wolaState,
      { amountGrosze: 1500, category: ProductCategory.CATEGORY_MEDICINE },
      NOW_SEC + 300,
      NOW_MS + 300_000,
    );
    wolaState = hReq2.nextState;
    const hPrompt2 = await clientParseRequest(honestAtWola, hReq2.qrText, trust, NOW_SEC + 301);
    if (!hPrompt2.ok) throw new Error(hPrompt2.error);
    const hSign2 = await clientProcessRequestAndSign(honestAtWola, hPrompt2.value, honestClient, {}, NOW_MS + 301_000);
    expect(hSign2.frameRawBytes).toBeLessThanOrEqual(QR_FRAME_MAX_RAW_BYTES);

    const hCommit2 = await merchantVerifyAndCommit(
      aptekaWola,
      wolaState,
      hSign2.qrText,
      trust,
      NOW_SEC + 302,
      NOW_MS + 302_000,
    );
    expect(hCommit2.ok).toBe(true);
    if (!hCommit2.ok) return;
    wolaState = hCommit2.nextState;
    expect(wolaState.flowCounts["1->2"]).toBe(1);

    // 5. Oszust z rollbackniętym snapshotem próbuje zrealizować tę samą e-Receptę w Aptece Wola
    const cloneReq = await merchantCreateRequest(
      aptekaWola,
      wolaState,
      { amountGrosze: 0, category: ProductCategory.CATEGORY_PRESCRIPTION },
      NOW_SEC + 400,
      NOW_MS + 400_000,
    );
    wolaState = cloneReq.nextState;
    const clonePrompt = await clientParseRequest(seniorSnapshot, cloneReq.qrText, trust, NOW_SEC + 401);
    if (!clonePrompt.ok) throw new Error(clonePrompt.error);
    const cloneSign = await clientProcessRequestAndSign(
      seniorSnapshot,
      clonePrompt.value,
      seniorClient,
      { prescriptionId: "RX-INS-2026-001" },
      NOW_MS + 401_000,
    );
    const cloneCommit = await merchantVerifyAndCommit(
      aptekaWola,
      wolaState,
      cloneSign.qrText,
      trust,
      NOW_SEC + 402,
      NOW_MS + 402_000,
    );
    expect(cloneCommit.ok).toBe(false);
    if (cloneCommit.ok) return;
    expect(cloneCommit.error).toBe(ErrorCode.RX_ALREADY_DISPENSED);
    expect(cloneCommit.logEntry?.status).toBe("FORK_REJECTED");
  });

  it("CUJ 3: Rollback double-spend wykryty offline przez Gossip w drugim sklepie + weryfikacja SyncUpload", async () => {
    const trust = await buildTrustAnchors(CA_PUBKEY_B64URL, TEST_MERCHANT_DIRECTORY);
    const klos = await setupMerchant(2);
    const piekarnia = await setupMerchant(3);
    let klosState = createTerminalState(2, 1);
    let piekarniaState = createTerminalState(3, 1);

    const { wallet: fraudInit, client: fraudClient } = await issueWalletForProfile("fraud");
    const { wallet: honestInit, client: honestClient } = await issueWalletForProfile("honest");
    const fraudRollback: ClientWalletState = structuredClone(fraudInit);

    // 1. Oszust płaci 80 PLN w Kłosie
    const fReq1 = await merchantCreateRequest(
      klos,
      klosState,
      { amountGrosze: 8000, category: ProductCategory.CATEGORY_FOOD },
      NOW_SEC,
      NOW_MS,
    );
    klosState = fReq1.nextState;
    const fPrompt1 = await clientParseRequest(fraudInit, fReq1.qrText, trust, NOW_SEC + 1);
    if (!fPrompt1.ok) throw new Error(fPrompt1.error);
    const fSign1 = await clientProcessRequestAndSign(fraudInit, fPrompt1.value, fraudClient, {}, NOW_MS + 1000);
    const fCommit1 = await merchantVerifyAndCommit(klos, klosState, fSign1.qrText, trust, NOW_SEC + 2, NOW_MS + 2000);
    expect(fCommit1.ok).toBe(true);
    if (!fCommit1.ok) return;
    klosState = fCommit1.nextState;

    // 2. Uczciwy klient przechodzi z Kłosa do Piekarni Róg
    const hReq1 = await merchantCreateRequest(
      klos,
      klosState,
      { amountGrosze: 1000, category: ProductCategory.CATEGORY_WATER },
      NOW_SEC + 20,
      NOW_MS + 20_000,
    );
    klosState = hReq1.nextState;
    const hPrompt1 = await clientParseRequest(honestInit, hReq1.qrText, trust, NOW_SEC + 21);
    if (!hPrompt1.ok) throw new Error(hPrompt1.error);
    const hSign1 = await clientProcessRequestAndSign(honestInit, hPrompt1.value, honestClient, {}, NOW_MS + 21_000);
    await merchantVerifyAndCommit(klos, klosState, hSign1.qrText, trust, NOW_SEC + 22, NOW_MS + 22_000);

    const hReq2 = await merchantCreateRequest(
      piekarnia,
      piekarniaState,
      { amountGrosze: 1200, category: ProductCategory.CATEGORY_FOOD },
      NOW_SEC + 40,
      NOW_MS + 40_000,
    );
    piekarniaState = hReq2.nextState;
    const hPrompt2 = await clientParseRequest(hSign1.nextWallet, hReq2.qrText, trust, NOW_SEC + 41);
    if (!hPrompt2.ok) throw new Error(hPrompt2.error);
    const hSign2 = await clientProcessRequestAndSign(
      hSign1.nextWallet,
      hPrompt2.value,
      honestClient,
      {},
      NOW_MS + 41_000,
    );
    const hCommit2 = await merchantVerifyAndCommit(
      piekarnia,
      piekarniaState,
      hSign2.qrText,
      trust,
      NOW_SEC + 42,
      NOW_MS + 42_000,
    );
    expect(hCommit2.ok).toBe(true);
    if (!hCommit2.ok) return;
    piekarniaState = hCommit2.nextState;

    // 3. Oszust z rollbackniętym stanem próbuje zapłacić 80 PLN w Piekarni Róg -> FORK_DETECTED!
    const fReq2 = await merchantCreateRequest(
      piekarnia,
      piekarniaState,
      { amountGrosze: 8000, category: ProductCategory.CATEGORY_FOOD },
      NOW_SEC + 60,
      NOW_MS + 60_000,
    );
    piekarniaState = fReq2.nextState;
    const fPrompt2 = await clientParseRequest(fraudRollback, fReq2.qrText, trust, NOW_SEC + 61);
    if (!fPrompt2.ok) throw new Error(fPrompt2.error);
    const fSign2 = await clientProcessRequestAndSign(fraudRollback, fPrompt2.value, fraudClient, {}, NOW_MS + 61_000);
    expect(fSign2.frameRawBytes).toBeLessThanOrEqual(QR_FRAME_MAX_RAW_BYTES);

    const fCommit2 = await merchantVerifyAndCommit(
      piekarnia,
      piekarniaState,
      fSign2.qrText,
      trust,
      NOW_SEC + 62,
      NOW_MS + 62_000,
    );
    expect(fCommit2.ok).toBe(false);
    if (fCommit2.ok) return;
    expect(fCommit2.error).toBe(ErrorCode.FORK_DETECTED);
    expect(fCommit2.logEntry?.status).toBe("FORK_REJECTED");

    // 4. SyncUpload do Centrali: oba paragony (zaakceptowany i odrzucony) weryfikują się przez openSyncUpload + openPaymentReceipt
    const edges = flowCountsToEdges({ "1->2": 3 });
    expect(edges).toEqual([{ from_district: 1, to_district: 2, crossing_count: 3 }]);

    const syncBytes = await buildSyncUpload(
      piekarnia,
      [hCommit2.logEntry.receiptEnvelopeB64Url, fCommit2.logEntry!.receiptEnvelopeB64Url],
      edges,
    );
    const openedSync = await openSyncUpload(syncBytes, trust);
    expect(openedSync.ok).toBe(true);
    if (!openedSync.ok) return;
    expect(openedSync.value.merchantId).toBe(piekarnia.merchantId);
    expect(openedSync.value.receipts.length).toBe(2);
    expect(openedSync.value.flows).toEqual(edges);

    // Centrala otwiera paragon nawet po wygaśnięciu certyfikatu (nowSec pominięte)
    const openedRejected = await openPaymentReceipt(openedSync.value.receipts[1]!, trust);
    expect(openedRejected.ok).toBe(true);
    if (!openedRejected.ok) return;
    expect(openedRejected.value.walletId).toBe(fraudInit.walletId);
    expect(openedRejected.value.txSeq).toBe(1);
  });

  it("idempotentny retry pending_tx oraz clientCancelPending (spalony tx_seq bez self-forka)", async () => {
    const trust = await buildTrustAnchors(CA_PUBKEY_B64URL, TEST_MERCHANT_DIRECTORY);
    const klos = await setupMerchant(2);
    let klosState = createTerminalState(2, 1);

    const { wallet: wInit, client } = await issueWalletForProfile("honest");
    // Ustawiamy wydatki na 250 PLN (25000 gr), aby przetestować krawędź limitu 300 PLN
    const wNearLimit: ClientWalletState = { ...wInit, cumulativeSpentGrosze: 25_000 };

    const req1 = await merchantCreateRequest(
      klos,
      klosState,
      { amountGrosze: 5000, category: ProductCategory.CATEGORY_FOOD },
      NOW_SEC,
      NOW_MS,
    );
    klosState = req1.nextState;

    const prompt1 = await clientParseRequest(wNearLimit, req1.qrText, trust, NOW_SEC + 1);
    if (!prompt1.ok) throw new Error(prompt1.error);
    const sign1 = await clientProcessRequestAndSign(wNearLimit, prompt1.value, client, {}, NOW_MS + 1000);
    expect(sign1.nextWallet.txSeq).toBe(1);
    expect(sign1.nextWallet.cumulativeSpentGrosze).toBe(30_000);

    // Ponowne wywołanie dla tego samego merchantNonce zwraca identyczny QR #2 i pozwala na re-skan QR #1 przy pełnym limicie
    const retryPrompt = await clientParseRequest(sign1.nextWallet, req1.qrText, trust, NOW_SEC + 2);
    expect(retryPrompt.ok).toBe(true);
    const sign1Retry = await clientProcessRequestAndSign(sign1.nextWallet, prompt1.value, client, {}, NOW_MS + 2000);
    expect(sign1Retry.qrText).toBe(sign1.qrText);
    expect(sign1Retry.nextWallet.txSeq).toBe(1);

    // Anulowanie przed skanem na terminalu: txSeq zostaje spalony (1), cumulative wraca do 25000
    const cancelled = clientCancelPending(sign1.nextWallet);
    expect(cancelled.pendingTx).toBeNull();
    expect(cancelled.txSeq).toBe(1);
    expect(cancelled.cumulativeSpentGrosze).toBe(25_000);

    // Nowe żądanie w sklepie -> klient podpisuje txSeq = 2, terminal akceptuje bez forka
    const req2 = await merchantCreateRequest(
      klos,
      klosState,
      { amountGrosze: 5000, category: ProductCategory.CATEGORY_FOOD },
      NOW_SEC + 10,
      NOW_MS + 10_000,
    );
    klosState = req2.nextState;
    const prompt2 = await clientParseRequest(cancelled, req2.qrText, trust, NOW_SEC + 11);
    if (!prompt2.ok) throw new Error(prompt2.error);
    const sign2 = await clientProcessRequestAndSign(cancelled, prompt2.value, client, {}, NOW_MS + 11_000);
    expect(sign2.nextWallet.txSeq).toBe(2);

    const commit2 = await merchantVerifyAndCommit(klos, klosState, sign2.qrText, trust, NOW_SEC + 12, NOW_MS + 12_000);
    expect(commit2.ok).toBe(true);
  });

  it("odrzuca replay (NONCE_MISMATCH), wygasły certyfikat, przekroczenie limitów i fałszywy klucz urządzenia; ignoruje błędny old_gossip", async () => {
    const trust = await buildTrustAnchors(CA_PUBKEY_B64URL, TEST_MERCHANT_DIRECTORY);
    const klos = await setupMerchant(2);
    let klosState = createTerminalState(2, 1);

    const { wallet, client } = await issueWalletForProfile("honest");

    // 1. Przekroczenie limitu pojedynczej transakcji (85 PLN > 80 PLN)
    const bigReq = await merchantCreateRequest(
      klos,
      klosState,
      { amountGrosze: 8500, category: ProductCategory.CATEGORY_FOOD },
      NOW_SEC,
      NOW_MS,
    );
    klosState = bigReq.nextState;
    expect(await clientParseRequest(wallet, bigReq.qrText, trust, NOW_SEC + 1)).toEqual(
      expect.objectContaining({ ok: false, error: ErrorCode.TX_LIMIT_EXCEEDED }),
    );

    // 2. Przekroczenie limitu całego portfela
    const almostEmpty: ClientWalletState = { ...wallet, cumulativeSpentGrosze: 28_000 };
    const overTotalReq = await merchantCreateRequest(
      klos,
      klosState,
      { amountGrosze: 3000, category: ProductCategory.CATEGORY_FOOD },
      NOW_SEC,
      NOW_MS,
    );
    klosState = overTotalReq.nextState;
    expect(await clientParseRequest(almostEmpty, overTotalReq.qrText, trust, NOW_SEC + 1)).toEqual(
      expect.objectContaining({ ok: false, error: ErrorCode.WALLET_LIMIT_EXCEEDED }),
    );

    // 3. Wygasły certyfikat (klient i terminal)
    const expiredTime = wallet.validUntilSec + 10;
    expect(await clientParseRequest(wallet, overTotalReq.qrText, trust, expiredTime)).toEqual(
      expect.objectContaining({ ok: false, error: ErrorCode.EXPIRED_CERTIFICATE }),
    );
    const pValid = await clientParseRequest(wallet, overTotalReq.qrText, trust, NOW_SEC + 1);
    if (!pValid.ok) throw new Error(pValid.error);
    const sValid = await clientProcessRequestAndSign(wallet, pValid.value, client, {}, NOW_MS + 1000);
    const expiredCommit = await merchantVerifyAndCommit(
      klos,
      klosState,
      sValid.qrText,
      trust,
      expiredTime,
      NOW_MS + 2000,
    );
    expect(expiredCommit.ok).toBe(false);
    if (!expiredCommit.ok) {
      expect(expiredCommit.error).toBe(ErrorCode.EXPIRED_CERTIFICATE);
    }

    // 4. Replay attack: ponowne wysłanie tego samego QR #2 przy nowym pendingRequest -> NONCE_MISMATCH
    const freshReq = await merchantCreateRequest(
      klos,
      klosState,
      { amountGrosze: 3000, category: ProductCategory.CATEGORY_FOOD },
      NOW_SEC + 20,
      NOW_MS + 20_000,
    );
    klosState = freshReq.nextState;
    const replayCommit = await merchantVerifyAndCommit(
      klos,
      klosState,
      sValid.qrText,
      trust,
      NOW_SEC + 21,
      NOW_MS + 21_000,
    );
    expect(replayCommit.ok).toBe(false);
    if (!replayCommit.ok) {
      expect(replayCommit.error).toBe(ErrorCode.NONCE_MISMATCH);
    }

    // 5. Uszkodzony/niezaufany old_gossip w QR #2 nie blokuje poprawnej płatności
    const reqForGossip = await merchantCreateRequest(
      klos,
      klosState,
      { amountGrosze: 2000, category: ProductCategory.CATEGORY_WATER },
      NOW_SEC + 30,
      NOW_MS + 30_000,
    );
    klosState = reqForGossip.nextState;
    const rogueKey = await generateDeviceKeyPair(false);
    const badGossip = await createSignedEnvelope(
      PayloadType.PAYLOAD_GOSSIP_BATCH,
      999,
      null,
      pb.GossipBatch.encode({ source_district: 99, wallet_records: [], rx_records: [] }).finish(),
      rogueKey.privateKey,
    );
    const walletWithBadGossip: ClientWalletState = {
      ...wallet,
      carriedGossipB64Url: envelopeToB64Url(badGossip),
    };
    const gPrompt = await clientParseRequest(walletWithBadGossip, reqForGossip.qrText, trust, NOW_SEC + 31);
    if (!gPrompt.ok) throw new Error(gPrompt.error);
    const gSign = await clientProcessRequestAndSign(walletWithBadGossip, gPrompt.value, client, {}, NOW_MS + 31_000);
    const gCommit = await merchantVerifyAndCommit(klos, klosState, gSign.qrText, trust, NOW_SEC + 32, NOW_MS + 32_000);
    expect(gCommit.ok).toBe(true);
    if (gCommit.ok) {
      expect(gCommit.gossipMerge).toBeNull();
    }

    // 6. Podmiana signer_pubkey w kopercie paragonu -> INVALID_SIGNATURE
    const tamperedReceiptFrame = decodeQrFrame(gSign.qrText);
    const otherKey = await generateDeviceKeyPair(false);
    tamperedReceiptFrame.primary!.signer_pubkey = await exportRawPubKey(otherKey.publicKey);
    const openBad = await openPaymentReceipt(
      envelopeFromB64Url(envelopeToB64Url(tamperedReceiptFrame.primary!)),
      trust,
      NOW_SEC + 32,
    );
    expect(openBad).toEqual(expect.objectContaining({ ok: false, error: ErrorCode.INVALID_SIGNATURE }));
  });
});
