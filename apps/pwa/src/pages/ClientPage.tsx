// Widok Klienta (moduł 14) — moduł mObywatela w motywie kryzysowym OLED (#000000).
//
// Przepływ (Technical Plan §3, Krok 2):
//   [Zapłać / Realizuj e-Receptę] -> skan QR #1 -> ekran potwierdzenia (sklep + kwota) -> 1 klik
//   -> QR #2 dla kasjera. Podpisany kod zostaje w `pendingTx`: „Pokaż kod ponownie” daje identyczny QR.
//
// Uwaga: klient nie dostaje potwierdzenia z terminala (brak kanału zwrotnego), więc `pendingTx` NIE jest
// automatycznie anulowany przy kolejnej transakcji — anulowanie to wyłącznie świadoma akcja, gdy kasjer
// nie zeskanował kodu. Automatyczne cofnięcie kwoty dałoby fałszywy FORK_DETECTED w następnym sklepie.
import { useCallback, useEffect, useState } from "react";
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
import { nowSec, useAction, useLocalStorage, useOnline } from "../lib/hooks";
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
  | { kind: "qr"; qrText: string; frameRawBytes: number; title: string }
  | { kind: "error"; code: ErrorCode; detail?: string };

export function ClientPage() {
  const [profileId, setProfileId] = useLocalStorage<DemoProfileId>("mtarcza.client.profile", "senior");
  /** Tryb prezentera (?demo=1): przełączanie profili, Snapshot/Rollback, dane debugowe. */
  const [demo] = useState(isDemoMode);
  const [record, setRecord] = useState<ClientWalletRecord | null | undefined>(undefined);
  const [view, setView] = useState<View>({ kind: "home" });
  const [selectedRxId, setSelectedRxId] = useState<string | undefined>(undefined);
  /** Zmiana klucza remontuje skaner (ponowna próba po błędzie przetwarzania). */
  const [scanKey, setScanKey] = useState(0);
  const action = useAction();
  const online = useOnline();
  const citizen = findDemoCitizen(profileId) ?? DEMO_CITIZENS[0]!;
  const wallet = record?.wallet ?? null;

  const reload = useCallback(async () => {
    setRecord((await loadClientRecord(profileId)) ?? null);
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
      );
      if (!res.ok) {
        setView({ kind: "error", code: res.error, detail: res.detail });
        return;
      }
      await saveClientRecord({ ...rec, wallet: res.value, rollbackSnapshot: null });
      // Jesteśmy online: zabierz na blackout aktualny katalog aktywowanych terminali.
      await tryRefreshMerchantDirectory();
      await reload();
    });

  const revoke = () =>
    action.run(async () => {
      if (!wallet) return;
      await revokeCertificate({ peselHash: citizen.peselHash, walletId: wallet.walletId });
      await saveClientWallet(profileId, null);
      await saveRollbackSnapshot(profileId, null);
      await reload();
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
        title: `${prompt.merchantName} · ${formatPln(prompt.amountGrosze)}`,
      });
    });

  const showPendingAgain = () => {
    const pending = wallet?.pendingTx;
    if (!pending) return;
    setView({
      kind: "qr",
      qrText: pending.qrText,
      frameRawBytes: qrTextRawBytes(pending.qrText),
      title: `${pending.merchantName} · ${formatPln(pending.amountGrosze)}`,
    });
  };

  const cancelPending = () =>
    action.run(async () => {
      if (!wallet?.pendingTx) return;
      const ok = window.confirm(
        "Anulować ostatnią transakcję?\n\nZrób to TYLKO, jeśli kasjer NIE zeskanował Twojego kodu " +
          "(np. wystawił nowy kod). Kwota wróci do salda, a numer transakcji zostanie pominięty.",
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
    return <p className="muted center">Ładowanie portfela…</p>;
  }

  if (view.kind === "error") {
    return (
      <StatusScreen
        kind="error"
        code={view.code}
        detail={view.detail}
        actionLabel="Wróć"
        onAction={() => setView({ kind: "home" })}
      />
    );
  }

  if (view.kind === "scan") {
    return (
      <div className="stack">
        <QrScanner
          key={scanKey}
          hint="Skieruj aparat na kod QR przy kasie"
          onScan={(text) => void onScanned(text)}
        />
        {action.busy && <p className="muted center">Sprawdzam podpis sklepu…</p>}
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
              Skanuj ponownie
            </button>
          </>
        )}
        <button type="button" className="btn btn-secondary btn-block" onClick={() => setView({ kind: "home" })}>
          Wróć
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
        <p className="muted">Sprawdź, czy wszystko się zgadza</p>
        <div className="card confirm-card">
          <p className="confirm-merchant">{prompt.merchantName}</p>
          <p className="muted">
            {prompt.districtName} · {categoryLabel(prompt.category)} · podpis sklepu zweryfikowany ✓
          </p>
          <p className="confirm-amount">{formatPln(prompt.amountGrosze)}</p>
        </div>

        {isRx && (
          <fieldset className="card rx-select">
            <legend>Którą e-Receptę realizujesz?</legend>
            {availableRx.length === 0 && <p className="text-warning">Brak aktywnych e-Recept w telefonie.</p>}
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
          {isRx ? "Zatwierdź realizację" : `Zapłać ${formatPln(prompt.amountGrosze)}`}
        </button>
        <button type="button" className="btn btn-secondary btn-block" onClick={() => setView({ kind: "home" })}>
          Odrzuć
        </button>
        {demo && (
          <p className="muted small">
            Kod sklepu: {prompt.frameRawBytes} B · Gossip: {prompt.gossipRecordCount} wpisów
          </p>
        )}
      </div>
    );
  }

  if (view.kind === "qr") {
    return (
      <div className="stack">
        <QrDisplay
          caption="Pokaż ten kod kasjerowi"
          text={view.qrText}
          frameRawBytes={view.frameRawBytes}
        />
        <p className="center">{view.title}</p>
        <button type="button" className="btn btn-primary btn-block" onClick={() => setView({ kind: "home" })}>
          Gotowe
        </button>
      </div>
    );
  }

  // --- Ekran główny ---------------------------------------------------------
  const now = nowSec();
  const expired = wallet ? wallet.validUntilSec <= now : false;
  const balance = wallet ? wallet.maxTotalGrosze - wallet.cumulativeSpentGrosze : 0;

  return (
    <div className="stack">
      {wallet ? (
        <section className="card wallet-card" aria-label="Portfel offline">
          <div className="wallet-head">
            <span className="wallet-label">
              <span className="wallet-flag" aria-hidden="true" />
              <span>Saldo offline</span>
            </span>
            <span className="wallet-owner">{citizen.displayName}</span>
          </div>
          <p className="balance">{formatPln(balance)}</p>
          <p className={expired ? "wallet-meta text-danger" : "wallet-meta"}>
            {expired ? "Certyfikat wygasł " : "Certyfikat ważny do "}
            {formatDateTime(wallet.validUntilSec)} · limit {formatPln(wallet.maxTxGrosze)} / transakcję
          </p>
          {wallet.prescriptions.length > 0 && (
            <ul className="rx-list">
              {wallet.prescriptions.map((rx) => (
                <li key={rx.prescriptionId} className={rx.dispensed ? "muted" : ""}>
                  <svg className="rx-icon" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M6 2h4v4h4v4h-4v4H6v-4H2V6h4z" fill="currentColor" />
                  </svg>
                  <span>
                    {rx.drugLabel} — 0 PLN {rx.dispensed ? "(zrealizowana)" : "(aktywna)"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <section className="card stack">
          <p className="card-title">Brak aktywnego portfela offline</p>
          <p className="muted">Pobierz 7-dniowy certyfikat online, aby płacić bez sieci i prądu.</p>
          {!demo && (
            <label className="field">
              {/* W produkcji tożsamość potwierdza logowanie do mObywatela; tu wybór profilu testowego. */}
              <span>Tożsamość (symulacja logowania mObywatelem)</span>
              <select value={profileId} onChange={(e) => setProfileId(e.target.value as DemoProfileId)}>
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
            {online ? "Pobierz certyfikat (online)" : "Brak internetu — nie można pobrać"}
          </button>
        </section>
      )}

      {action.error && <p className="banner banner-error">{action.error}</p>}

      <button
        type="button"
        className="btn btn-primary btn-xl btn-block btn-pay"
        disabled={!wallet || expired || action.busy}
        onClick={() => {
          if (online) void tryRefreshMerchantDirectory();
          setView({ kind: "scan" });
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3.25 6v1.63a.62.62 0 1 1-1.25 0V7c0-.41 0-.74.01-1 .01-.33.03-.57.07-.78a4 4 0 0 1 3.14-3.14c.21-.04.45-.06.78-.07.26-.01.59-.01 1-.01h.63a.62.62 0 1 1 0 1.25H6A2.75 2.75 0 0 0 3.25 6Zm0 12v-1.63a.62.62 0 1 0-1.25 0V17c0 .41 0 .74.01 1 .01.33.03.57.07.78a4 4 0 0 0 3.14 3.14c.21.04.45.06.78.07.26.01.59.01 1 .01h.63a.62.62 0 1 0 0-1.25H6A2.75 2.75 0 0 1 3.25 18ZM21.99 6c.01.26.01.59.01 1v.63a.62.62 0 1 1-1.25 0V6A2.75 2.75 0 0 0 18 3.25h-1.63a.62.62 0 1 1 0-1.25H17c.41 0 .74 0 1 .01.33.01.57.03.78.07a4 4 0 0 1 3.14 3.14c.04.21.06.45.07.78ZM20.75 18v-1.63a.62.62 0 1 1 1.25 0V17c0 .41 0 .74-.01 1a4 4 0 0 1-3.21 3.92c-.21.04-.45.06-.78.07-.26.01-.59.01-1 .01h-.63a.62.62 0 1 1 0-1.25H18A2.75 2.75 0 0 0 20.75 18Z" fill="currentColor" />
        </svg>
        {/* U+2011: łącznik niełamiący — przycisk nie łamie się jako „e-” / „Receptę” */}
        <span>Zapłać / Realizuj e{"\u2011"}Receptę</span>
      </button>

      {wallet?.pendingTx && (
        <section className="card pending-card">
          <p className="muted">Ostatni kod</p>
          <p>
            {wallet.pendingTx.merchantName} · <strong>{formatPln(wallet.pendingTx.amountGrosze)}</strong>
          </p>
          <div className="row">
            <button type="button" className="btn btn-secondary" onClick={showPendingAgain}>
              Pokaż kod ponownie
            </button>
            <button type="button" className="btn btn-ghost" disabled={action.busy} onClick={() => void cancelPending()}>
              Anuluj (wycofaj numer tx)
            </button>
          </div>
        </section>
      )}

      {!demo && wallet && (
        <details className="card">
          <summary>Zarządzaj portfelem</summary>
          <div className="stack">
            <p className="muted small">
              Zmieniasz telefon? Zwróć certyfikat, póki działa internet. Dopiero wtedy pobierzesz go na nowym
              urządzeniu.
            </p>
            <button
              type="button"
              className="btn btn-secondary btn-block"
              disabled={!online || action.busy}
              onClick={() => {
                if (
                  window.confirm("Zwrócić certyfikat? Na tym telefonie nie zapłacisz, dopóki nie pobierzesz nowego.")
                ) {
                  void revoke();
                }
              }}
            >
              Zwróć certyfikat (zmiana telefonu)
            </button>
          </div>
        </details>
      )}

      {demo && (
        <details className="card demo-panel">
          <summary>Panel demo</summary>
          <div className="stack">
            <label className="field">
              <span>Profil obywatela</span>
              <select value={profileId} onChange={(e) => setProfileId(e.target.value as DemoProfileId)}>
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
                {wallet ? "Odnów certyfikat" : "Pobierz certyfikat"}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!online || !wallet || action.busy}
                onClick={() => void revoke()}
              >
                Zwróć certyfikat
              </button>
            </div>

            <div className="row">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!wallet || action.busy}
                onClick={() => void takeSnapshot()}
              >
                Zapisz stan (snapshot)
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={!record?.rollbackSnapshot || action.busy}
                onClick={() => void simulateRollback()}
              >
                Symuluj Rollback + usuń Gossip
              </button>
            </div>
            {record?.rollbackSnapshot && (
              <p className="muted small">
                Snapshot z {new Date(record.rollbackSnapshot.takenAtMs).toLocaleTimeString("pl-PL")}: tx_seq{" "}
                {record.rollbackSnapshot.state.txSeq}, wydane{" "}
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
                <dt>Niesiony Gossip</dt>
                <dd>{wallet.carriedGossipB64Url ? `${b64UrlRawBytes(wallet.carriedGossipB64Url)} B` : "brak"}</dd>
              </dl>
            )}
          </div>
        </details>
      )}
    </div>
  );
}
