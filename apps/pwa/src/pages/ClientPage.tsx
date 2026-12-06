// Widok Klienta (moduł 14) — moduł mObywatela w motywie kryzysowym OLED (#000000).
//
// Przepływ (Technical Plan §3, Krok 2):
//   [Zapłać / Realizuj e-Receptę] -> skan QR #1 -> ekran potwierdzenia (sklep + kwota) -> 1 klik
//   -> QR #2 dla kasjera. Podpisany kod zostaje w `pendingTx`: „Pokaż kod ponownie” daje identyczny QR.
//
// Uwaga: klient nie dostaje potwierdzenia z terminala (brak kanału zwrotnego), więc `pendingTx` NIE jest
// automatycznie anulowany przy kolejnej transakcji — anulowanie to wyłącznie świadoma akcja, gdy kasjer
// nie zeskanował kodu. Automatyczne cofnięcie kwoty dałoby fałszywy FORK_DETECTED w następnym sklepie.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEMO_CITIZENS,
  ProductCategory,
  clientCancelPending,
  clientParseRequest,
  clientProcessRequestAndSign,
  createClientWalletState,
  exportRawPubKey,
  findDemoCitizen,
  fromBase64Url,
  generateDeviceKeyPair,
  toBase64Url,
  type ClientPaymentPrompt,
  type ClientWalletState,
  type DemoProfileId,
  type ErrorCode,
} from "@mtarcza/core";
import { QrDisplay } from "../components/QrDisplay";
import { QrScanner } from "../components/QrScanner";
import { StatusScreen } from "../components/StatusScreen";
import { issueCertificate, revokeCertificate } from "../lib/api";
import {
  b64UrlRawBytes,
  categoryLabel,
  formatDateTime,
  formatPln,
  qrTextRawBytes,
} from "../lib/format";
import { nowSec, useAction, useLocalStorage, useNowSec, useOnline } from "../lib/hooks";
import { certificateStatus, formatRemaining, type CertificateStatus } from "../lib/certificate";
import { locale, plural, t } from "../lib/i18n";
import { getTrustAnchors, tryRefreshMerchantDirectory } from "../lib/trust";
import { isDemoMode } from "../lib/roles";
import {
  loadClientRecord,
  saveClientRecord,
  saveClientWallet,
  saveRollbackSnapshot,
  type ClientWalletRecord,
} from "../storage/db";

type View =
  | { kind: "home" }
  | { kind: "scan" }
  | { kind: "confirm"; prompt: ClientPaymentPrompt }
  | { kind: "qr"; qrText: string; frameRawBytes: number; merchantName: string; amountGrosze: number }
  | { kind: "error"; code: ErrorCode; detail?: string };

export function ClientPage() {
  const [profileId, setProfileId] = useLocalStorage<DemoProfileId>("mtarcza.client.profile", "senior");
  const profileIdRef = useRef(profileId);
  profileIdRef.current = profileId;
  /** Tryb prezentera (?demo=1): przełączanie profili, Snapshot/Rollback, dane debugowe. */
  const [demo] = useState(isDemoMode);
  const [record, setRecord] = useState<ClientWalletRecord | null | undefined>(undefined);
  const [view, setView] = useState<View>({ kind: "home" });
  const [selectedRxId, setSelectedRxId] = useState<string | undefined>(undefined);
  /** Zmiana klucza remontuje skaner (ponowna próba po błędzie przetwarzania). */
  const [scanKey, setScanKey] = useState(0);
  const action = useAction();
  const online = useOnline();
  // Odliczanie ważności certyfikatu: przerysowanie co minutę, nawet gdy ekran stoi otwarty.
  useNowSec();
  const citizen = findDemoCitizen(profileId) ?? DEMO_CITIZENS[0]!;
  const wallet = record?.wallet ?? null;

  const reload = useCallback(async () => {
    const target = profileId;
    const loaded = (await loadClientRecord(target)) ?? null;
    if (profileIdRef.current === target) setRecord(loaded);
  }, [profileId]);

  useEffect(() => {
    setRecord(undefined);
    setView({ kind: "home" });
    void reload();
  }, [reload]);

  // -------------------------------------------------------------------------
  // Akcje online (certyfikat)
  // -------------------------------------------------------------------------

  async function ensureDeviceKey(): Promise<ClientWalletRecord> {
    const existing = await loadClientRecord(profileId);
    if (existing) return existing;
    const keyPair = await generateDeviceKeyPair(false);
    const created: ClientWalletRecord = {
      profileId,
      privateKey: keyPair.privateKey,
      publicKeyRawB64Url: toBase64Url(await exportRawPubKey(keyPair.publicKey)),
      wallet: null,
      rollbackSnapshot: null,
    };
    await saveClientRecord(created);
    return created;
  }

  const issue = () =>
    action.run(async () => {
      const rec = await ensureDeviceKey();
      const issued = await issueCertificate({
        peselHash: citizen.peselHash,
        clientPubkeyB64Url: rec.publicKeyRawB64Url,
        tier: citizen.tier,
      });
      const res = await createClientWalletState(
        profileId,
        issued,
        { privateKey: rec.privateKey, publicKeyRaw: fromBase64Url(rec.publicKeyRawB64Url) },
        await getTrustAnchors(),
        rec.wallet ?? rec.retiredWallet ?? null, // ten sam wallet_id -> kontynuacja tx_seq i sumy wydatków
      );
      if (!res.ok) {
        setView({ kind: "error", code: res.error, detail: res.detail });
        return;
      }
      await saveClientRecord({ ...rec, wallet: res.value, retiredWallet: null, rollbackSnapshot: null });
      // Jesteśmy online: zabierz na blackout aktualny katalog aktywowanych terminali.
      await tryRefreshMerchantDirectory();
      if (profileIdRef.current === profileId) await reload();
    });

  const revoke = () =>
    action.run(async () => {
      if (!wallet) return;
      const target = profileId;
      await revokeCertificate({ peselHash: citizen.peselHash, walletId: wallet.walletId });
      const rec = await loadClientRecord(target);
      if (rec) await saveClientRecord({ ...rec, wallet: null, retiredWallet: wallet, rollbackSnapshot: null });
      if (profileIdRef.current === target) await reload();
    });

  // -------------------------------------------------------------------------
  // Płatność offline
  // -------------------------------------------------------------------------

  const onScanned = (qrText: string) =>
    action.run(async () => {
      if (!wallet) return;
      const res = await clientParseRequest(wallet, qrText, await getTrustAnchors(), nowSec());
      if (!res.ok) {
        setView({ kind: "error", code: res.error, detail: res.detail });
        return;
      }
      if (res.value.category === ProductCategory.CATEGORY_PRESCRIPTION) {
        setSelectedRxId(wallet.prescriptions.find((p) => !p.dispensed)?.prescriptionId);
      }
      setView({ kind: "confirm", prompt: res.value });
    });

  const approve = (prompt: ClientPaymentPrompt) =>
    action.run(async () => {
      if (!wallet || !record) return;
      const isRx = prompt.category === ProductCategory.CATEGORY_PRESCRIPTION;
      const signed = await clientProcessRequestAndSign(
        wallet,
        prompt,
        { privateKey: record.privateKey, publicKeyRaw: fromBase64Url(record.publicKeyRawB64Url) },
        { prescriptionId: isRx ? selectedRxId : undefined },
        Date.now(),
      );
      await saveClientWallet(profileId, signed.nextWallet);
      await reload();
      setView({
        kind: "qr",
        qrText: signed.qrText,
        frameRawBytes: signed.frameRawBytes,
        merchantName: prompt.merchantName,
        amountGrosze: prompt.amountGrosze,
      });
    });

  const showPendingAgain = () => {
    const pending = wallet?.pendingTx;
    if (!pending) return;
    action.clearError();
    setView({
      kind: "qr",
      qrText: pending.qrText,
      frameRawBytes: qrTextRawBytes(pending.qrText),
      merchantName: pending.merchantName,
      amountGrosze: pending.amountGrosze,
    });
  };

  const cancelPending = () =>
    action.run(async () => {
      if (!wallet?.pendingTx) return;
      const ok = window.confirm(
        t(
          "Anulować ostatnią transakcję?\n\nZrób to TYLKO, jeśli kasjer NIE zeskanował Twojego kodu " +
            "(np. wystawił nowy kod). Kwota wróci do salda, a numer transakcji zostanie pominięty.",
          "Cancel the last transaction?\n\nDo this ONLY if the cashier did NOT scan your code " +
            "(e.g. they created a new code). The amount returns to your balance and the transaction number is skipped.",
        ),
      );
      if (!ok) return;
      await saveClientWallet(profileId, clientCancelPending(wallet));
      await reload();
    });

  // -------------------------------------------------------------------------
  // Panel demo: atak Rollback (CUJ 2 / CUJ 3)
  // -------------------------------------------------------------------------

  const takeSnapshot = () =>
    action.run(async () => {
      if (!wallet) return;
      await saveRollbackSnapshot(profileId, { takenAtMs: Date.now(), state: structuredClone(wallet) });
      await reload();
    });

  const simulateRollback = () =>
    action.run(async () => {
      const snapshot = record?.rollbackSnapshot;
      if (!snapshot) return;
      // Oszust cofa stan aplikacji (ten sam klucz prywatny!) i wyrzuca niesioną paczkę Gossip.
      const rolledBack: ClientWalletState = {
        ...structuredClone(snapshot.state),
        carriedGossipB64Url: null,
        pendingTx: null,
      };
      await saveClientWallet(profileId, rolledBack);
      await reload();
    });

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  if (record === undefined) {
    return <p className="muted center">{t("Ładowanie portfela…", "Loading wallet…")}</p>;
  }

  if (view.kind === "error") {
    return (
      <StatusScreen
        kind="error"
        code={view.code}
        detail={view.detail}
        actionLabel={t("Wróć", "Back")}
        onAction={() => {
          action.clearError();
          setView({ kind: "home" });
        }}
      >
        {/* Błąd na tym etapie zawsze poprzedza podpis płatności: saldo się nie zmieniło. */}
        <p className="status-hint">
          {t("Spokojnie — nic nie zostało pobrane z Twojego portfela.", "Don't worry — nothing was taken from your wallet.")}
        </p>
      </StatusScreen>
    );
  }

  if (view.kind === "scan") {
    return (
      <div className="stack">
        {!action.error && (
          <QrScanner
            key={scanKey}
            hint={t("Skieruj aparat na kod QR przy kasie", "Point the camera at the QR code at the till")}
            onScan={(text) => void onScanned(text)}
          />
        )}
        {action.busy && <p className="muted center">{t("Sprawdzam podpis sklepu…", "Checking the shop’s signature…")}</p>}
        {action.error && (
          <>
            <p className="banner banner-error">{action.error}</p>
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={() => {
                action.clearError();
                setScanKey((k) => k + 1);
              }}
            >
              {t("Skanuj ponownie", "Scan again")}
            </button>
          </>
        )}
        <button
          type="button"
          className="btn btn-secondary btn-block"
          onClick={() => {
            action.clearError();
            setView({ kind: "home" });
          }}
        >
          {t("Wróć", "Back")}
        </button>
      </div>
    );
  }

  if (view.kind === "confirm") {
    const { prompt } = view;
    const isRx = prompt.category === ProductCategory.CATEGORY_PRESCRIPTION;
    const availableRx = wallet?.prescriptions.filter((p) => !p.dispensed) ?? [];
    const canApprove = !isRx || selectedRxId !== undefined;
    return (
      <div className="stack confirm">
        <p className="muted">{t("Sprawdź, czy wszystko się zgadza", "Check that everything is correct")}</p>
        <div className="card confirm-card">
          <p className="confirm-merchant">{prompt.merchantName}</p>
          <p className="muted">
            {prompt.districtName} · {categoryLabel(prompt.category)} ·{" "}
            {t("podpis sklepu zweryfikowany ✓", "shop signature verified ✓")}
          </p>
          <p className="confirm-amount">{formatPln(prompt.amountGrosze)}</p>
        </div>

        {isRx && (
          <fieldset className="card rx-select">
            <legend>{t("Którą e-Receptę realizujesz?", "Which e-Prescription are you filling?")}</legend>
            {availableRx.length === 0 && <p className="text-warning">
                {t("Brak aktywnych e-Recept w telefonie.", "No active e-Prescriptions on this phone.")}
              </p>}
            {availableRx.map((rx) => (
              <label key={rx.prescriptionId} className="rx-option">
                <input
                  type="radio"
                  name="rx"
                  checked={selectedRxId === rx.prescriptionId}
                  onChange={() => setSelectedRxId(rx.prescriptionId)}
                />
                <span>
                  <strong>{rx.drugLabel}</strong>
                  <span className="muted"> · {rx.prescriptionId}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}

        {action.error && <p className="banner banner-error">{action.error}</p>}
        <button
          type="button"
          className="btn btn-primary btn-xl btn-block"
          disabled={action.busy || !canApprove}
          onClick={() => void approve(prompt)}
        >
          {isRx
            ? t("Zatwierdź realizację", "Confirm dispensing")
            : t(`Zapłać ${formatPln(prompt.amountGrosze)}`, `Pay ${formatPln(prompt.amountGrosze)}`)}
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-block"
          onClick={() => {
            action.clearError();
            setView({ kind: "home" });
          }}
        >
          {t("Odrzuć", "Decline")}
        </button>
        {demo && (
          <p className="muted small">
            {t("Kod sklepu", "Shop code")}: {prompt.frameRawBytes} B · Gossip: {prompt.gossipRecordCount}{" "}
            {plural(prompt.gossipRecordCount, "wpis", "wpisy", "wpisów", "entry", "entries")}
          </p>
        )}
      </div>
    );
  }

  if (view.kind === "qr") {
    return (
      <div className="stack">
        <QrDisplay
          caption={t("Pokaż ten kod kasjerowi", "Show this code to the cashier")}
          text={view.qrText}
          frameRawBytes={view.frameRawBytes}
        />
        <p className="center">
          {view.merchantName} · {formatPln(view.amountGrosze)}
        </p>
        <button
          type="button"
          className="btn btn-primary btn-block"
          onClick={() => {
            action.clearError();
            setView({ kind: "home" });
          }}
        >
          {t("Gotowe", "Done")}
        </button>
      </div>
    );
  }

  // --- Ekran główny ---------------------------------------------------------
  const cert = wallet ? certificateStatus(wallet.validUntilSec, nowSec()) : null;
  const expired = cert?.kind === "expired";
  const balance = wallet ? wallet.maxTotalGrosze - wallet.cumulativeSpentGrosze : 0;

  return (
    <div className="stack">
      {wallet ? (
        <section className="card wallet-card" aria-label={t("Portfel offline", "Offline wallet")}>
          <div className="wallet-head">
            <span className="wallet-label">
              <span className="wallet-flag" aria-hidden="true" />
              <span>{t("Saldo offline", "Offline balance")}</span>
            </span>
            <span className="wallet-owner">{citizen.displayName}</span>
          </div>
          <p className="balance">{formatPln(balance)}</p>
          <p className={expired ? "wallet-meta text-danger" : "wallet-meta"}>
            {expired ? t("Certyfikat wygasł ", "Certificate expired ") : t("Certyfikat ważny do ", "Certificate valid until ")}
            {formatDateTime(wallet.validUntilSec)} · {t("limit", "limit")} {formatPln(wallet.maxTxGrosze)} /{" "}
            {t("transakcję", "transaction")}
          </p>
          {wallet.prescriptions.length > 0 && (
            <ul className="rx-list">
              {wallet.prescriptions.map((rx) => (
                <li key={rx.prescriptionId} className={rx.dispensed ? "muted" : ""}>
                  <svg className="rx-icon" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M6 2h4v4h4v4h-4v4H6v-4H2V6h4z" fill="currentColor" />
                  </svg>
                  <span>
                    {rx.drugLabel} — 0 PLN{" "}
                    {rx.dispensed ? t("(zrealizowana)", "(dispensed)") : t("(aktywna)", "(active)")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <section className="card stack">
          <p className="card-title">{t("Brak aktywnego portfela offline", "No active offline wallet")}</p>
          <p className="muted">
            {t(
              "Pobierz 7-dniowy certyfikat online, aby płacić bez sieci i prądu.",
              "Download the 7-day certificate online to pay without network or power.",
            )}
          </p>
          {!demo && (
            <label className="field">
              {/* W produkcji tożsamość potwierdza logowanie do mObywatela; tu wybór profilu testowego. */}
              <span>{t("Tożsamość (symulacja logowania mObywatelem)", "Identity (simulated mObywatel login)")}</span>
              <select
                value={profileId}
                disabled={action.busy}
                onChange={(e) => {
                  action.clearError();
                  setProfileId(e.target.value as DemoProfileId);
                }}
              >
                {DEMO_CITIZENS.map((c) => (
                  <option key={c.profileId} value={c.profileId}>
                    {c.displayName}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            className="btn btn-primary btn-block"
            disabled={!online || action.busy}
            onClick={() => void issue()}
          >
            {online
              ? t("Pobierz certyfikat (online)", "Download certificate (online)")
              : t("Brak internetu — pobierzesz go po powrocie sieci", "No internet — download it when the connection is back")}
          </button>
        </section>
      )}

      {wallet && cert && (
        <WalletNotice cert={cert} online={online} busy={action.busy} onRenew={() => void issue()} />
      )}
      {!wallet && !online && (
        <p className="notice notice-calm" role="status">
          <strong className="notice-title">{t("Spokojnie, to nic pilnego", "Don’t worry, this can wait")}</strong>
          {t(
            "Certyfikat pobierzesz, gdy tylko złapiesz zasięg — wystarczy chwila połączenia.",
            "You can download the certificate as soon as you get a signal — a moment online is enough.",
          )}
        </p>
      )}

      {action.error && <p className="banner banner-error">{action.error}</p>}

      <button
        type="button"
        className="btn btn-primary btn-xl btn-block btn-pay"
        disabled={!wallet || expired || action.busy}
        onClick={() => {
          action.clearError();
          if (online) void tryRefreshMerchantDirectory();
          setView({ kind: "scan" });
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3.25 6v1.63a.62.62 0 1 1-1.25 0V7c0-.41 0-.74.01-1 .01-.33.03-.57.07-.78a4 4 0 0 1 3.14-3.14c.21-.04.45-.06.78-.07.26-.01.59-.01 1-.01h.63a.62.62 0 1 1 0 1.25H6A2.75 2.75 0 0 0 3.25 6Zm0 12v-1.63a.62.62 0 1 0-1.25 0V17c0 .41 0 .74.01 1 .01.33.03.57.07.78a4 4 0 0 0 3.14 3.14c.21.04.45.06.78.07.26.01.59.01 1 .01h.63a.62.62 0 1 0 0-1.25H6A2.75 2.75 0 0 1 3.25 18ZM21.99 6c.01.26.01.59.01 1v.63a.62.62 0 1 1-1.25 0V6A2.75 2.75 0 0 0 18 3.25h-1.63a.62.62 0 1 1 0-1.25H17c.41 0 .74 0 1 .01.33.01.57.03.78.07a4 4 0 0 1 3.14 3.14c.04.21.06.45.07.78ZM20.75 18v-1.63a.62.62 0 1 1 1.25 0V17c0 .41 0 .74-.01 1a4 4 0 0 1-3.21 3.92c-.21.04-.45.06-.78.07-.26.01-.59.01-1 .01h-.63a.62.62 0 1 1 0-1.25H18A2.75 2.75 0 0 0 20.75 18Z" fill="currentColor" />
        </svg>
        {/* U+2011: łącznik niełamiący — przycisk nie łamie się jako „e-” / „Receptę” */}
        <span>{t("Zapłać / Realizuj e\u2011Receptę", "Pay / Fill e\u2011Prescription")}</span>
      </button>

      {wallet?.pendingTx && (
        <section className="card pending-card">
          <p className="muted">{t("Ostatni kod", "Last code")}</p>
          <p>
            {wallet.pendingTx.merchantName} · <strong>{formatPln(wallet.pendingTx.amountGrosze)}</strong>
          </p>
          <button type="button" className="btn btn-secondary btn-block" onClick={showPendingAgain}>
            {t("Pokaż kod ponownie", "Show code again")}
          </button>
          <button type="button" className="btn btn-danger btn-compact btn-block" disabled={action.busy} onClick={() => void cancelPending()}>
            {t("Anuluj (wycofaj numer tx)", "Cancel (withdraw tx number)")}
          </button>
        </section>
      )}

      {!demo && wallet && (
        <details className="card">
          <summary>{t("Zarządzaj portfelem", "Manage wallet")}</summary>
          <div className="stack">
            <p className="muted small">
              {t(
                "Zmieniasz telefon? Zwróć certyfikat, póki działa internet. Dopiero wtedy pobierzesz go na nowym urządzeniu.",
                "Changing phones? Return the certificate while the internet works. Only then can you download it on the new device.",
              )}
            </p>
            <button
              type="button"
              className="btn btn-secondary btn-block"
              disabled={!online || action.busy}
              onClick={() => {
                if (
                  window.confirm(
                    t(
                      "Zwrócić certyfikat? Na tym telefonie nie zapłacisz, dopóki nie pobierzesz nowego.",
                      "Return the certificate? You won’t be able to pay on this phone until you download a new one.",
                    ),
                  )
                ) {
                  void revoke();
                }
              }}
            >
              {t("Zwróć certyfikat (zmiana telefonu)", "Return certificate (changing phones)")}
            </button>
          </div>
        </details>
      )}

      {demo && (
        <details className="card demo-panel">
          <summary>{t("Panel demo", "Demo panel")}</summary>
          <div className="stack">
            <label className="field">
              <span>{t("Profil obywatela", "Citizen profile")}</span>
              <select
                value={profileId}
                disabled={action.busy}
                onChange={(e) => {
                  action.clearError();
                  setProfileId(e.target.value as DemoProfileId);
                }}
              >
                {DEMO_CITIZENS.map((c) => (
                  <option key={c.profileId} value={c.profileId}>
                    {c.displayName}
                  </option>
                ))}
              </select>
            </label>

            <div className="row">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!online || action.busy}
                onClick={() => void issue()}
              >
                {wallet ? t("Odnów certyfikat", "Renew certificate") : t("Pobierz certyfikat", "Download certificate")}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!online || !wallet || action.busy}
                onClick={() => void revoke()}
              >
                {t("Zwróć certyfikat", "Return certificate")}
              </button>
            </div>

            <div className="row">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!wallet || action.busy}
                onClick={() => void takeSnapshot()}
              >
                {t("Zapisz stan (snapshot)", "Save state (snapshot)")}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={!record?.rollbackSnapshot || action.busy}
                onClick={() => void simulateRollback()}
              >
                {t("Symuluj Rollback + usuń Gossip", "Simulate rollback + drop Gossip")}
              </button>
            </div>
            {record?.rollbackSnapshot && (
              <p className="muted small">
                {t("Snapshot z", "Snapshot from")} {new Date(record.rollbackSnapshot.takenAtMs).toLocaleTimeString(locale())}:
                tx_seq {record.rollbackSnapshot.state.txSeq}, {t("wydane", "spent")}{" "}
                {formatPln(record.rollbackSnapshot.state.cumulativeSpentGrosze)}
              </p>
            )}

            {wallet && (
              <dl className="debug-grid">
                <dt>wallet_id_short</dt>
                <dd>{wallet.walletIdShortHex}</dd>
                <dt>tx_seq</dt>
                <dd>{wallet.txSeq}</dd>
                <dt>cumulative_spent</dt>
                <dd>{formatPln(wallet.cumulativeSpentGrosze)}</dd>
                <dt>prev_tx_hash</dt>
                <dd>{wallet.prevTxHashHex}</dd>
                <dt>{t("Niesiony Gossip", "Carried Gossip")}</dt>
                <dd>{wallet.carriedGossipB64Url ? `${b64UrlRawBytes(wallet.carriedGossipB64Url)} B` : t("brak", "none")}</dd>
              </dl>
            )}
          </div>
        </details>
      )}
    </div>
  );
}

/**
 * Pod saldem: przypomnienie o ważności certyfikatu (≤ 48 h i po wygaśnięciu, z odnowieniem online)
 * albo spokojny komunikat, że portfel działa także bez internetu.
 */
function WalletNotice({
  cert,
  online,
  busy,
  onRenew,
}: {
  cert: CertificateStatus;
  online: boolean;
  busy: boolean;
  onRenew: () => void;
}) {
  if (cert.kind === "ok") {
    return (
      <p className="notice notice-calm" role="status">
        {online ? (
          <>
            <strong className="notice-title">{t("Jesteś przygotowany", "You’re prepared")}</strong>
            {t(
              `Jeśli zabraknie internetu lub prądu, nadal zapłacisz w punktach mTarczy. Certyfikat ważny jeszcze ${formatRemaining(cert.secondsLeft)}.`,
              `If the internet or power goes out, you can still pay at mTarcza points. Certificate valid for ${formatRemaining(cert.secondsLeft)} more.`,
            )}
          </>
        ) : (
          <>
            <strong className="notice-title">
              {t("Spokojnie — brak internetu nie przeszkadza", "Don’t worry — no internet is not a problem")}
            </strong>
            {t(
              "Płacisz kodem QR w punktach mTarczy. Saldo i e-Recepty są zapisane w tym telefonie.",
              "Pay with a QR code at mTarcza points. Your balance and e-Prescriptions are stored on this phone.",
            )}
          </>
        )}
      </p>
    );
  }

  const expired = cert.kind === "expired";
  return (
    <section className={`notice ${expired ? "notice-danger" : "notice-warning"}`} role="alert">
      <strong className="notice-title">
        {expired
          ? t("Certyfikat wygasł — płatności offline są wstrzymane", "Certificate expired — offline payments are paused")
          : t(
              `Certyfikat wygasa za ${formatRemaining(cert.secondsLeft)}`,
              `Certificate expires in ${formatRemaining(cert.secondsLeft)}`,
            )}
      </strong>
      <span>
        {online
          ? expired
            ? t("Odnów go teraz — to zajmie chwilę.", "Renew it now — it only takes a moment.")
            : t(
                "Odnów go teraz, póki masz internet — bez ważnego certyfikatu nie zapłacisz offline.",
                "Renew it now while you have internet — without a valid certificate you can’t pay offline.",
              )
          : expired
            ? t(
                "Odnowisz go, gdy tylko wróci internet — wystarczy chwila połączenia.",
                "You can renew it as soon as the internet is back — a moment online is enough.",
              )
            : t(
                "Odnów go, gdy tylko złapiesz internet. Do tego czasu płacisz normalnie.",
                "Renew it as soon as you get online. Until then, you can pay as usual.",
              )}
      </span>
      {online && (
        <button type="button" className="btn btn-secondary btn-block btn-renew" disabled={busy} onClick={onRenew}>
          {expired ? t("Odnów certyfikat", "Renew certificate") : t("Odnów teraz", "Renew now")}
        </button>
      )}
    </section>
  );
}
