// Widok Terminala Sklepu / Apteki (moduł 15). Transakcje w pełni offline, synchronizacja z Centralą online.
//
// Przepływ (Technical Plan §3, Kroki 1 i 3):
//   formularz (kwota + kategoria / tryb e-Recepty) -> QR #1 -> skan QR #2 klienta
//   -> ZIELONY ekran (dla apteki z nazwą leku) albo CZERWONY z kodem ErrorCode.
// Stan każdego z 6 punktów demo jest odizolowany w IndexedDB (partycja po merchantId).
// Punkt trzeba raz aktywować online kodem ze sztabu: telefon generuje własną parę kluczy
// (extractable: false), a Centrala rejestruje klucz publiczny. Bez aktywacji terminal nie podpisze
// kodu QR ani paczki rozliczeniowej.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEMO_DISTRICTS,
  DEMO_MERCHANTS,
  FLAG_FORK_DETECTED,
  ProductCategory,
  createTerminalState,
  findDemoMerchant,
  merchantCreateRequest,
  merchantVerifyAndCommit,
  type BatchActivationCodesResponse,
  type CommitResult,
  type DemoMerchant,
  type MerchantType,
  type SettlementLogEntry,
  type SyncResponse,
  type TerminalState,
} from "@mtarcza/core";
import { QrDisplay } from "../components/QrDisplay";
import { QrScanner } from "../components/QrScanner";
import { StatusScreen } from "../components/StatusScreen";
import { signalResult } from "../lib/feedback";
import { categoryLabel, formatPln, formatTime, parsePlnToGrosze, qrTextRawBytes } from "../lib/format";
import { nowSec, useAction, useLocalStorage, useOnline } from "../lib/hooks";
import { activateTerminal, getMerchantContext, getTrustAnchors } from "../lib/trust";
import { STAFF_TOKEN_KEY, isDemoMode } from "../lib/roles";
import { plural, t } from "../lib/i18n";
import { AUTO_SYNC_DELAY_MS, AUTO_SYNC_RETRY_MS, shouldAutoSync, syncTerminal } from "../lib/terminalSync";
import {
  commitTerminalResult,
  listSettlements,
  listTerminalKeyIds,
  loadTerminalState,
  resetTerminal,
  saveTerminalState,
} from "../storage/db";

type View =
  | { kind: "form" }
  | { kind: "request"; qrText: string; frameRawBytes: number; gossipRecordCount?: number; amountGrosze: number; category: ProductCategory }
  | { kind: "scan" }
  | { kind: "result"; result: CommitResult };

const QUICK_AMOUNTS_PLN = [10, 20, 45, 80];

const SALE_CATEGORIES: ProductCategory[] = [
  ProductCategory.CATEGORY_WATER,
  ProductCategory.CATEGORY_FOOD,
  ProductCategory.CATEGORY_MEDICINE,
];

function defaultCategory(type: MerchantType): ProductCategory {
  if (type === "WATER_POINT") return ProductCategory.CATEGORY_WATER;
  if (type === "PHARMACY") return ProductCategory.CATEGORY_MEDICINE;
  return ProductCategory.CATEGORY_FOOD;
}

const districtName = (id: number) => DEMO_DISTRICTS.find((d) => d.districtId === id)?.name ?? `#${id}`;

export function TerminalPage() {
  const [merchantId, setMerchantId] = useLocalStorage<number>("mtarcza.terminal.merchantId", 2);
  const merchant: DemoMerchant = findDemoMerchant(merchantId) ?? DEMO_MERCHANTS[0]!;
  const isPharmacy = merchant.merchantType === "PHARMACY";

  const [state, setState] = useState<TerminalState | null>(null);
  const [log, setLog] = useState<SettlementLogEntry[]>([]);
  const [view, setView] = useState<View>({ kind: "form" });
  const [amountInput, setAmountInput] = useState("");
  const [category, setCategory] = useState<ProductCategory>(defaultCategory(merchant.merchantType));
  const [rxMode, setRxMode] = useState(false);
  const [scanKey, setScanKey] = useState(0);
  const [syncResult, setSyncResult] = useState<SyncResponse | null>(null);
  /** ID punktów aktywowanych na tym urządzeniu; null = jeszcze nie wczytano. */
  const [activatedIds, setActivatedIds] = useState<number[] | null>(null);
  const [activationCode, setActivationCode] = useState("");
  const action = useAction();
  const online = useOnline();
  const [demo] = useState(isDemoMode);
  /** Ręczna wysyłka do Centrali w toku: blokuje wystawienie kodu, żeby nie ścigać zapisów stanu. */
  const [manualSyncing, setManualSyncing] = useState(false);
  const [autoSyncing, setAutoSyncing] = useState(false);
  const syncing = manualSyncing || autoSyncing;
  const syncInFlight = useRef(false);
  /** Wynik ostatniej synchronizacji automatycznej (do cichej linii statusu). */
  const [autoSync, setAutoSync] = useState<{ atMs: number; ok: boolean } | null>(null);

  const merchantIdRef = useRef(merchantId);
  merchantIdRef.current = merchantId;

  const { run } = action;
  const load = useCallback(
    () =>
      run(async () => {
        const m = findDemoMerchant(merchantId) ?? DEMO_MERCHANTS[0]!;
        const keys = await listTerminalKeyIds();
        const stored = await loadTerminalState(m.merchantId);
        const settlements = await listSettlements(m.merchantId);
        if (merchantIdRef.current !== m.merchantId) return;
        setActivatedIds(keys);
        setState(stored ?? createTerminalState(m.merchantId, m.districtId));
        setLog(settlements);
      }),
    [merchantId, run],
  );

  useEffect(() => {
    setState(null);
    setView({ kind: "form" });
    setSyncResult(null);
    setAutoSync(null);
    setRxMode(false);
    setAmountInput("");
    setActivationCode("");
    setCategory(defaultCategory((findDemoMerchant(merchantId) ?? DEMO_MERCHANTS[0]!).merchantType));
    void load();
  }, [merchantId, load]);

  // -------------------------------------------------------------------------
  // Krok 1: wystawienie QR #1
  // -------------------------------------------------------------------------

  const amountGrosze = rxMode ? 0 : parsePlnToGrosze(amountInput);
  const effectiveCategory = rxMode ? ProductCategory.CATEGORY_PRESCRIPTION : category;
  const canCreate = state !== null && !manualSyncing && (rxMode || (amountGrosze !== null && amountGrosze > 0));

  const createRequest = () =>
    action.run(async () => {
      const targetId = merchant.merchantId;
      if (!state || amountGrosze === null) return;
      const ctx = await getMerchantContext(merchant);
      const r = await merchantCreateRequest(
        ctx,
        state,
        { amountGrosze, category: effectiveCategory },
        nowSec(),
        Date.now(),
      );
      await saveTerminalState(r.nextState);
      if (merchantIdRef.current !== targetId) return;
      setState(r.nextState);
      setView({
        kind: "request",
        qrText: r.qrText,
        frameRawBytes: r.frameRawBytes,
        gossipRecordCount: r.gossipRecordCount,
        amountGrosze,
        category: effectiveCategory,
      });
    });

  const showPendingRequest = () => {
    action.clearError();
    const pending = state?.pendingRequest;
    if (!pending) {
      setView({ kind: "form" });
      return;
    }
    setView({
      kind: "request",
      qrText: pending.qrText,
      frameRawBytes: qrTextRawBytes(pending.qrText),
      amountGrosze: pending.amountGrosze,
      category: pending.category,
    });
  };

  // -------------------------------------------------------------------------
  // Krok 3: weryfikacja QR #2 i zapis
  // -------------------------------------------------------------------------

  const onReceiptScanned = (qrText: string) =>
    action.run(async () => {
      const targetId = merchant.merchantId;
      if (!state) return;
      const ctx = await getMerchantContext(merchant);
      const result = await merchantVerifyAndCommit(ctx, state, qrText, await getTrustAnchors(), nowSec(), Date.now());
      await commitTerminalResult(result.nextState, result.logEntry);
      const settlements = await listSettlements(targetId);
      if (merchantIdRef.current !== targetId) return;
      setState(result.nextState);
      setLog(settlements);
      setView({ kind: "result", result });
      signalResult(result.ok);
    });

  const nextCustomer = () => {
    action.clearError();
    setView({ kind: "form" });
    setAmountInput("");
    setRxMode(false);
  };

  // -------------------------------------------------------------------------
  // Synchronizacja z Centralą (online)
  // -------------------------------------------------------------------------

  const unsynced = log.filter((e) => !e.synced);
  const flowEntries = Object.entries(state?.flowCounts ?? {}).filter(([, n]) => n > 0);

  const activated = activatedIds?.includes(merchant.merchantId) ?? false;

  /** Jedna wysyłka naraz; wynik trafia do widoku tylko, jeśli kasjer nie zmienił w międzyczasie punktu. */
  const runSync = useCallback(
    async (mode: "manual" | "auto") => {
      if (syncInFlight.current) return;
      syncInFlight.current = true;
      if (mode === "manual") setManualSyncing(true);
      else setAutoSyncing(true);
      try {
        const outcome = await syncTerminal(merchant);
        if (!outcome || merchantIdRef.current !== merchant.merchantId) return;
        if (mode === "auto") setAutoSync({ atMs: Date.now(), ok: true });
        if (outcome.state) setState(outcome.state);
        setLog(outcome.log);
        if (mode === "manual") setSyncResult(outcome.response);
      } catch (err) {
        // Automat milczy (ponowi za chwilę); błąd ręcznej synchronizacji pokazuje useAction.
        if (mode === "manual") throw err;
        console.warn("[mTarcza] Automatyczna synchronizacja nieudana", err);
        if (merchantIdRef.current === merchant.merchantId) {
          setAutoSync({ atMs: Date.now(), ok: false });
        }
      } finally {
        syncInFlight.current = false;
        if (mode === "manual") setManualSyncing(false);
        else setAutoSyncing(false);
      }
    },
    [merchant],
  );

  const sync = () => action.run(() => runSync("manual"));

  // Automatyczna synchronizacja: po powrocie sieci i po każdym kliencie (powrót do formularza),
  // z ponawianiem, dopóki zostały niewysłane paragony lub przepływy.
  const wantsAutoSync = shouldAutoSync({
    activated,
    online,
    idle: view.kind === "form" && !action.busy,
    unsyncedReceipts: unsynced.length,
    pendingFlowEdges: flowEntries.length,
  });
  useEffect(() => {
    if (!wantsAutoSync) return;
    const first = window.setTimeout(() => void runSync("auto"), AUTO_SYNC_DELAY_MS);
    const retry = window.setInterval(() => void runSync("auto"), AUTO_SYNC_RETRY_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(retry);
    };
  }, [wantsAutoSync, runSync]);


  const activate = () =>
    action.run(async () => {
      await activateTerminal(merchant, activationCode);
      setActivationCode("");
      await load();
    });

  const activateAllDemo = () =>
    action.run(async () => {
      let staffToken = sessionStorage.getItem(STAFF_TOKEN_KEY)?.trim() || "sztab-demo";
      const fetchBatch = (tok: string) =>
        fetch("/api/admin/merchants/activation-codes/batch", {
          method: "POST",
          headers: {
            authorization: `Bearer ${tok}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({ onlyUnenrolled: true }),
        });

      let res = await fetchBatch(staffToken);
      if (res.status === 401) {
        const entered = window.prompt(
          t(
            "Podaj kod dostępu do panelu Sztabu (MTARCZA_STAFF_TOKEN):",
            "Enter the crisis staff panel access code (MTARCZA_STAFF_TOKEN):",
          ),
          "",
        );
        if (!entered?.trim()) return;
        staffToken = entered.trim();
        res = await fetchBatch(staffToken);
      }
      if (!res.ok) {
        throw new Error(
          t(
            `Nie udało się pobrać kodów aktywacyjnych (HTTP ${res.status})`,
            `Could not fetch activation codes (HTTP ${res.status})`,
          ),
        );
      }
      sessionStorage.setItem(STAFF_TOKEN_KEY, staffToken);
      const { codes } = (await res.json()) as BatchActivationCodesResponse;
      try {
        for (const c of codes) {
          if (activatedIds?.includes(c.merchantId)) continue;
          const target = findDemoMerchant(c.merchantId);
          if (target) await activateTerminal(target, c.activationCode);
        }
        setActivationCode("");
      } finally {
        await load();
      }
    });

  const reset = () =>
    action.run(async () => {
      const question = t(
        `Wyczyścić cały stan i rejestr punktu „${merchant.name}”? (reset demo)`,
        `Clear all state and the register of “${merchant.name}”? (demo reset)`,
      );
      if (!window.confirm(question)) return;
      await resetTerminal(merchant.merchantId);
      await load();
    });

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  if (view.kind === "result") {
    const { result } = view;
    if (result.ok) {
      return (
        <StatusScreen
          kind="success"
          title={t("ZAAKCEPTOWANO", "ACCEPTED")}
          actionLabel={t("Następny klient", "Next customer")}
          onAction={nextCustomer}
        >
          <p className="status-amount">{formatPln(result.amountGrosze)}</p>
          <p className="status-hint">
            {categoryLabel(result.category)} · {t("bez połączenia z siecią", "no network connection needed")}
          </p>
          {result.drugLabel && (
            <p className="status-drug">
              {t("Wydaj", "Hand out")}: <strong>{result.drugLabel}</strong>
            </p>
          )}
          {result.gossipMerge && (
            <p className="status-code">
              {t("Gossip od klienta", "Gossip from customer")}: +{result.gossipMerge.walletRecordsMerged}{" "}
              {t("portfeli", "wallets")}, +{result.gossipMerge.rxRecordsAdded} {t("e-Recept", "e-Prescriptions")}
              {result.gossipMerge.newForkFlags > 0 && (
                <>
                  , {result.gossipMerge.newForkFlags} {t("nowych forków", "new forks")}
                </>
              )}
            </p>
          )}
        </StatusScreen>
      );
    }
    return (
      <StatusScreen
        kind="error"
        code={result.error}
        detail={result.detail}
        actionLabel={t("Następny klient", "Next customer")}
        onAction={nextCustomer}
      >
        {result.logEntry && (
          <p className="status-hint">
            {t("Odrzucony paragon zapisano do audytu Centrali.", "The rejected receipt was saved for central audit.")}
          </p>
        )}
      </StatusScreen>
    );
  }

  return (
    <div className="stack">
      {view.kind === "form" && (
        <section className="card terminal-head stack">
          <label className="field">
            <span className="field-head">
              <span>{t("Punkt sprzedaży", "Point of sale")}</span>
              <span className="small muted">ID {merchant.merchantId} · {merchant.districtName}</span>
            </span>
            <select
              value={merchantId}
              disabled={action.busy || manualSyncing}
              onChange={(e) => {
                action.clearError();
                setActivationCode("");
                setMerchantId(Number(e.target.value));
              }}
            >
              {[
                { label: t("Aktywne na tym telefonie", "Active on this phone"), active: true },
                { label: t("Aktywuj nowy punkt", "Activate a new point"), active: false },
              ].map((group) => {
                const items = DEMO_MERCHANTS.filter((m) => (activatedIds ?? []).includes(m.merchantId) === group.active);
                return items.length === 0 ? null : (
                  <optgroup key={group.label} label={group.label}>
                    {items.map((m) => (
                      <option key={m.merchantId} value={m.merchantId}>
                        {m.name} · {m.districtName}
                        {group.active ? "" : t(" (nieaktywny)", " (inactive)")}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
          </label>
          {demo && activatedIds !== null && activatedIds.length < DEMO_MERCHANTS.length && (
            <button
              type="button"
              className="btn btn-ghost btn-compact"
              disabled={!online || action.busy}
              onClick={() => void activateAllDemo()}
            >
              {online ? t("Aktywuj wszystkie punkty demo", "Activate all demo points") : t("Aktywacja wymaga sieci", "Activation requires network")}
            </button>
          )}
        </section>
      )}

      {view.kind === "form" && action.error && <p className="banner banner-error">{action.error}</p>}

      {activatedIds !== null && !activated && (
        <section className="card stack" aria-label={t("Aktywacja terminala", "Terminal activation")}>
          <p className="card-title">
            {t(`Aktywuj terminal punktu „${merchant.name}”`, `Activate the terminal of “${merchant.name}”`)}
          </p>
          <p className="muted">
            {t(
              "Wpisz jednorazowy kod ze Sztabu, aby aktywować ten punkt online.",
              "Enter the one-time code from crisis staff to activate this point online.",
            )}
          </p>
          <label className="field">
            <span>{t("Kod aktywacyjny", "Activation code")}</span>
            <input
              className="activation-input"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="XXXX-XXXX"
              value={activationCode}
              onChange={(e) => {
                action.clearError();
                setActivationCode(e.target.value);
              }}
            />
          </label>
          <button
            type="button"
            className="btn btn-primary btn-xl btn-block"
            disabled={!online || action.busy || activationCode.trim().length === 0}
            onClick={() => void activate()}
          >
            {online
              ? t("Aktywuj terminal", "Activate terminal")
              : t("Aktywacja po powrocie sieci", "Activation when the network is back")}
          </button>
        </section>
      )}

      {activated && view.kind === "form" && !online && (
        <p className="notice notice-calm" role="status">
          <strong className="notice-title">
            {t("Brak sieci — obsługuj klientów normalnie", "No network — serve customers as usual")}
          </strong>
          {t(
            "Płatności działają offline. Paragony są bezpiecznie zapisane w tym telefonie i wyślą się same, gdy wróci sieć.",
            "Payments work offline. Receipts are safely stored on this phone and will be sent automatically when the network is back.",
          )}
        </p>
      )}

      {activated && view.kind === "form" && (
        <section className="card pos-form">
          {isPharmacy && (
            <div className="segmented" role="group" aria-label={t("Rodzaj transakcji", "Transaction type")}>
              <button
                type="button"
                className={!rxMode ? "active" : ""}
                onClick={() => {
                  action.clearError();
                  setRxMode(false);
                }}
              >
                {t("Sprzedaż", "Sale")}
              </button>
              <button
                type="button"
                className={rxMode ? "active" : ""}
                onClick={() => {
                  action.clearError();
                  setRxMode(true);
                }}
              >
                {t("e-Recepta (0 PLN)", "e-Prescription (0 PLN)")}
              </button>
            </div>
          )}

          {rxMode ? (
            <p className="rx-mode-info">
              {t(
                "Darmowa realizacja e-Recepty offline. Apteka weryfikuje podpis i ślepy hash.",
                "Free e-Prescription dispensing offline. The pharmacy verifies the signature and blind hash.",
              )}
            </p>
          ) : (
            <>
              <label className="field">
                <span>{t("Kwota (PLN)", "Amount (PLN)")}</span>
                <input
                  className="amount-input"
                  inputMode="decimal"
                  placeholder={t("0,00", "0.00")}
                  value={amountInput}
                  onChange={(e) => {
                    action.clearError();
                    setAmountInput(e.target.value);
                  }}
                />
              </label>
              <div className="chips">
                {QUICK_AMOUNTS_PLN.map((pln) => (
                  <button
                    key={pln}
                    type="button"
                    className={amountInput === String(pln) ? "chip active" : "chip"}
                    onClick={() => {
                      action.clearError();
                      setAmountInput(String(pln));
                    }}
                  >
                    {pln} zł
                  </button>
                ))}
              </div>
              {amountGrosze !== null && amountGrosze > 8000 && (
                <p className="small text-warning" role="status">
                  {t(
                    "Kwota przekracza standardowy limit 80,00 PLN na jedną transakcję (portfel klienta może ją odrzucić).",
                    "Amount exceeds the standard 80.00 PLN per-transaction limit (the customer's wallet may reject it).",
                  )}
                </p>
              )}
              <div className="segmented" role="group" aria-label={t("Kategoria", "Category")}>
                {SALE_CATEGORIES.map((c) => (
                  <button key={c} type="button" className={category === c ? "active" : ""} onClick={() => setCategory(c)}>
                    {categoryLabel(c)}
                  </button>
                ))}
              </div>
            </>
          )}

          <button
            type="button"
            className="btn btn-primary btn-xl btn-block"
            disabled={!canCreate || action.busy}
            onClick={() => void createRequest()}
          >
            {rxMode
              ? t("Wystaw kod e-Recepty", "Create e-Prescription code")
              : amountGrosze
                ? t(`Wystaw kod: ${formatPln(amountGrosze)}`, `Create code: ${formatPln(amountGrosze)}`)
                : t("Wpisz kwotę", "Enter amount")}
          </button>
          {state?.pendingRequest && (
            <button type="button" className="btn btn-ghost btn-block" onClick={showPendingRequest}>
              {t("Pokaż ostatni kod ponownie", "Show last code again")} ({formatPln(state.pendingRequest.amountGrosze)})
            </button>
          )}
        </section>
      )}

      {view.kind === "request" && (
        <section className="stack">
          <QrDisplay
            caption={`${t("Klient skanuje", "Customer scans")}: ${formatPln(view.amountGrosze)} · ${categoryLabel(view.category)}`}
            text={view.qrText}
            frameRawBytes={view.frameRawBytes}
            gossipRecordCount={view.gossipRecordCount}
          />
          <button
            type="button"
            className="btn btn-primary btn-xl btn-block"
            onClick={() => {
              action.clearError();
              setView({ kind: "scan" });
            }}
          >
            {t("Skanuj kod klienta", "Scan customer code")}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-block"
            onClick={() => {
              action.clearError();
              setView({ kind: "form" });
            }}
          >
            {t("Anuluj transakcję", "Cancel transaction")}
          </button>
        </section>
      )}

      {view.kind === "scan" && (
        <section className="stack">
          {!action.error && (
            <QrScanner
              key={scanKey}
              hint={t("Zeskanuj kod z telefonu klienta", "Scan the code on the customer’s phone")}
              onScan={(text) => void onReceiptScanned(text)}
            />
          )}
          {action.busy && <p className="muted center">{t("Weryfikuję podpisy offline…", "Verifying signatures offline…")}</p>}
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
          <button type="button" className="btn btn-secondary btn-block" onClick={showPendingRequest}>
            {t("Wróć do kodu sklepu", "Back to shop code")}
          </button>
        </section>
      )}

      {activated && view.kind === "form" && state && (() => {
        const forkCount = state.crdt.wallets.filter((w) => (w.flags & FLAG_FORK_DETECTED) !== 0).length;
        return (
        <>
          <section className="card stack">
            <p className="card-title-muted">{t("Stan lokalny terminala", "Local terminal state")}</p>
            <div className="stats">
              <div className={state.crdt.wallets.length === 0 ? "stat-zero" : ""}>
                <span className="stat-value">{state.crdt.wallets.length}</span>
                <span className="stat-label">
                  {plural(state.crdt.wallets.length, "portfel w CRDT", "portfele w CRDT", "portfeli w CRDT", "wallet in CRDT", "wallets in CRDT")}
                </span>
              </div>
              <div className={forkCount > 0 ? "stat-danger" : "stat-zero"}>
                <span className="stat-value">{forkCount}</span>
                <span className="stat-label">{t("z flagą FORK", "with FORK flag")}</span>
              </div>
              <div className={state.crdt.rxNullifiers.length === 0 ? "stat-zero" : ""}>
                <span className="stat-value">{state.crdt.rxNullifiers.length}</span>
                <span className="stat-label">
                  {plural(
                    state.crdt.rxNullifiers.length,
                    "zużyta e-Recepta",
                    "zużyte e-Recepty",
                    "zużytych e-Recept",
                    "used e-Prescription",
                    "used e-Prescriptions",
                  )}
                </span>
              </div>
              <div className={unsynced.length > 0 ? "stat-warn" : "stat-zero"}>
                <span className="stat-value">{unsynced.length}</span>
                <span className="stat-label">{t("do synchronizacji", "to sync")}</span>
              </div>
            </div>
            {flowEntries.length > 0 && (
              <div>
                <p className="muted small">
                  {t("Przejścia klientów między dzielnicami (anonimowe):", "Customer movements between districts (anonymous):")}
                </p>
                <ul className="flow-list">
                  {flowEntries.map(([key, count]) => {
                    const [from, to] = key.split("->").map(Number) as [number, number];
                    return (
                      <li key={key}>
                        {districtName(from)} → {districtName(to)}: <strong>{count}</strong>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-compact btn-block"
              disabled={!online || action.busy || syncing || (unsynced.length === 0 && flowEntries.length === 0)}
              onClick={() => void sync()}
            >
              {syncing
                ? t("Synchronizuję…", "Syncing…")
                : online
                  ? t("Synchronizuj z Centralą", "Sync with central server")
                  : t("Synchronizacja po powrocie sieci", "Sync when the network is back")}
            </button>
            {autoSync && (
              <p className={`small ${autoSync.ok ? "muted" : "text-warning"}`} role="status">
                {autoSync.ok
                  ? t(
                      `Zsynchronizowano automatycznie o ${formatTime(autoSync.atMs)}`,
                      `Synced automatically at ${formatTime(autoSync.atMs)}`,
                    )
                  : t(
                      `Automatyczna synchronizacja: próba o ${formatTime(autoSync.atMs)} nieudana, ponowię`,
                      `Automatic sync: attempt at ${formatTime(autoSync.atMs)} failed, will retry`,
                    )}
              </p>
            )}
            {syncResult && (
              <p className="banner banner-success">
                {t(
                  `Zsynchronizowano: przyjęte ${syncResult.acceptedReceipts}, duplikaty ${syncResult.duplicateIgnored}, odrzucone ${syncResult.invalidRejected}, nowe forki ${syncResult.newForksDetected}, klony e-Recept ${syncResult.newRxClonesDetected}`,
                  `Synced: accepted ${syncResult.acceptedReceipts}, duplicates ${syncResult.duplicateIgnored}, rejected ${syncResult.invalidRejected}, new forks ${syncResult.newForksDetected}, e-Prescription clones ${syncResult.newRxClonesDetected}`,
                )}
              </p>
            )}
          </section>

          <section className="card">
            {log.length === 0 ? (
              <div className="section-head">
                <p className="card-title-muted">
                  {t("Rejestr rozliczeniowy", "Settlement register")} ({log.length})
                </p>
                <span className="muted small">{t("Brak transakcji.", "No transactions.")}</span>
              </div>
            ) : (
              <>
                <p className="card-title-muted">
                  {t("Rejestr rozliczeniowy", "Settlement register")} ({log.length})
                </p>
                <div className="table-scroll">
                  <table className="log-table">
                    <thead>
                      <tr>
                        <th>{t("Godz.", "Time")}</th>
                        <th>{t("Kwota", "Amount")}</th>
                        <th>{t("Kat.", "Cat.")}</th>
                        <th>Status</th>
                        <th>Sync</th>
                      </tr>
                    </thead>
                    <tbody>
                      {log.map((e) => (
                        <tr key={e.id ?? e.txHashHex} className={e.status === "FORK_REJECTED" ? "row-danger" : ""}>
                          <td>{formatTime(e.createdAtMs)}</td>
                          <td>{formatPln(e.amountGrosze)}</td>
                          <td>{categoryLabel(e.category)}</td>
                          <td>{e.status === "ACCEPTED" ? "✓" : (e.errorCode ?? t("ODRZUCONO", "REJECTED"))}</td>
                          <td>{e.synced ? "✓" : "–"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            {demo && (
              <button
                type="button"
                className="btn btn-ghost btn-compact"
                disabled={action.busy}
                onClick={() => void reset()}
              >
                {t("Reset punktu (demo)", "Reset point (demo)")}
              </button>
            )}
          </section>
        </>
        );
      })()}
    </div>
  );
}
