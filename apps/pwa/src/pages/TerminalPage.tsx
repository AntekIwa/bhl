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
  /** Wysyłka do Centrali w toku (ręczna lub automatyczna): blokuje wystawienie kodu, żeby nie ścigać zapisów stanu. */
  const [syncing, setSyncing] = useState(false);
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
        setActivatedIds(await listTerminalKeyIds());
        const stored = await loadTerminalState(m.merchantId);
        setState(stored ?? createTerminalState(m.merchantId, m.districtId));
        setLog(await listSettlements(m.merchantId));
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
  const canCreate = state !== null && !syncing && (rxMode || (amountGrosze !== null && amountGrosze > 0));

  const createRequest = () =>
    action.run(async () => {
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
      if (!state) return;
      const ctx = await getMerchantContext(merchant);
      const result = await merchantVerifyAndCommit(ctx, state, qrText, await getTrustAnchors(), nowSec(), Date.now());
      await commitTerminalResult(result.nextState, result.logEntry);
      setState(result.nextState);
      setLog(await listSettlements(merchant.merchantId));
      setView({ kind: "result", result });
      signalResult(result.ok);
    });

  const nextCustomer = () => {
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
      setSyncing(true);
      try {
        const outcome = await syncTerminal(merchant);
        if (!outcome || merchantIdRef.current !== merchant.merchantId) return;
        if (mode === "auto") setAutoSync({ atMs: Date.now(), ok: true });
        if (outcome.state) setState(outcome.state);
        setLog(outcome.log);
        setSyncResult(outcome.response);
      } catch (err) {
        // Automat milczy (ponowi za chwilę); błąd ręcznej synchronizacji pokazuje useAction.
        if (mode === "manual") throw err;
        console.warn("[mTarcza] Automatyczna synchronizacja nieudana", err);
        if (merchantIdRef.current === merchant.merchantId) {
          setAutoSync({ atMs: Date.now(), ok: false });
        }
      } finally {
        syncInFlight.current = false;
        setSyncing(false);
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
        const entered = window.prompt("Podaj kod dostępu do panelu Sztabu (MTARCZA_STAFF_TOKEN):", "");
        if (!entered?.trim()) return;
        staffToken = entered.trim();
        res = await fetchBatch(staffToken);
      }
      if (!res.ok) {
        throw new Error(`Nie udało się pobrać kodów aktywacyjnych (HTTP ${res.status})`);
      }
      sessionStorage.setItem(STAFF_TOKEN_KEY, staffToken);
      const { codes } = (await res.json()) as BatchActivationCodesResponse;
      for (const c of codes) {
        if (activatedIds?.includes(c.merchantId)) continue;
        const target = findDemoMerchant(c.merchantId);
        if (target) await activateTerminal(target, c.activationCode);
      }
      setActivationCode("");
      await load();
    });

  const reset = () =>
    action.run(async () => {
      if (!window.confirm(`Wyczyścić cały stan i rejestr punktu „${merchant.name}”? (reset demo)`)) return;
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
        <StatusScreen kind="success" title="ZAAKCEPTOWANO" actionLabel="Następny klient" onAction={nextCustomer}>
          <p className="status-amount">{formatPln(result.amountGrosze)}</p>
          <p className="status-hint">{categoryLabel(result.category)} · bez połączenia z siecią</p>
          {result.drugLabel && (
            <p className="status-drug">
              Wydaj: <strong>{result.drugLabel}</strong>
            </p>
          )}
          {result.gossipMerge && (
            <p className="status-code">
              Gossip od klienta: +{result.gossipMerge.walletRecordsMerged} portfeli, +{result.gossipMerge.rxRecordsAdded}{" "}
              e-Recept
              {result.gossipMerge.newForkFlags > 0 && <>, {result.gossipMerge.newForkFlags} nowych forków</>}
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
        actionLabel="Następny klient"
        onAction={nextCustomer}
      >
        {result.logEntry && <p className="status-hint">Odrzucony paragon zapisano do audytu Centrali.</p>}
      </StatusScreen>
    );
  }

  return (
    <div className="stack">
      <section className="card terminal-head stack">
        <label className="field">
          <span className="field-head">
            <span>Punkt sprzedaży</span>
            <span className="small muted">ID {merchant.merchantId} · {merchant.districtName}</span>
          </span>
          <select
            value={merchantId}
            onChange={(e) => {
              setActivationCode("");
              setMerchantId(Number(e.target.value));
            }}
          >
            {[
              { label: "Aktywne na tym telefonie", active: true },
              { label: "Aktywuj nowy punkt", active: false },
            ].map((group) => {
              const items = DEMO_MERCHANTS.filter((m) => (activatedIds ?? []).includes(m.merchantId) === group.active);
              return items.length === 0 ? null : (
                <optgroup key={group.label} label={group.label}>
                  {items.map((m) => (
                    <option key={m.merchantId} value={m.merchantId}>
                      {m.name} · {m.districtName}
                      {group.active ? "" : " (nieaktywny)"}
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
            {online ? "Aktywuj wszystkie punkty demo" : "Aktywacja wymaga sieci"}
          </button>
        )}
      </section>

      {action.error && <p className="banner banner-error">{action.error}</p>}

      {activatedIds !== null && !activated && (
        <section className="card stack" aria-label="Aktywacja terminala">
          <p className="card-title">Aktywuj terminal punktu „{merchant.name}”</p>
          <p className="muted">Wpisz jednorazowy kod ze Sztabu, aby aktywować ten punkt online.</p>
          <label className="field">
            <span>Kod aktywacyjny</span>
            <input
              className="activation-input"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="XXXX-XXXX"
              value={activationCode}
              onChange={(e) => setActivationCode(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn btn-primary btn-xl btn-block"
            disabled={!online || action.busy || activationCode.trim().length === 0}
            onClick={() => void activate()}
          >
            {online ? "Aktywuj terminal" : "Aktywacja po powrocie sieci"}
          </button>
        </section>
      )}

      {activated && view.kind === "form" && (
        <section className="card pos-form">
          {isPharmacy && (
            <div className="segmented" role="group" aria-label="Rodzaj transakcji">
              <button type="button" className={!rxMode ? "active" : ""} onClick={() => setRxMode(false)}>
                Sprzedaż
              </button>
              <button type="button" className={rxMode ? "active" : ""} onClick={() => setRxMode(true)}>
                e-Recepta (0 PLN)
              </button>
            </div>
          )}

          {rxMode ? (
            <p className="rx-mode-info">
              Darmowa realizacja e-Recepty offline. Apteka weryfikuje podpis i ślepy hash.
            </p>
          ) : (
            <>
              <label className="field">
                <span>Kwota (PLN)</span>
                <input
                  className="amount-input"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                />
              </label>
              <div className="chips">
                {QUICK_AMOUNTS_PLN.map((pln) => (
                  <button
                    key={pln}
                    type="button"
                    className={amountInput === String(pln) ? "chip active" : "chip"}
                    onClick={() => setAmountInput(String(pln))}
                  >
                    {pln} zł
                  </button>
                ))}
              </div>
              <div className="segmented" role="group" aria-label="Kategoria">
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
            {rxMode ? "Wystaw kod e-Recepty" : amountGrosze ? `Wystaw kod: ${formatPln(amountGrosze)}` : "Wpisz kwotę"}
          </button>
          {state?.pendingRequest && (
            <button type="button" className="btn btn-ghost btn-block" onClick={showPendingRequest}>
              Pokaż ostatni kod ponownie ({formatPln(state.pendingRequest.amountGrosze)})
            </button>
          )}
        </section>
      )}

      {view.kind === "request" && (
        <section className="stack">
          <QrDisplay
            caption={`Klient skanuje: ${formatPln(view.amountGrosze)} · ${categoryLabel(view.category)}`}
            text={view.qrText}
            frameRawBytes={view.frameRawBytes}
            gossipRecordCount={view.gossipRecordCount}
          />
          <button type="button" className="btn btn-primary btn-xl btn-block" onClick={() => setView({ kind: "scan" })}>
            Skanuj kod klienta
          </button>
          <button type="button" className="btn btn-secondary btn-block" onClick={() => setView({ kind: "form" })}>
            Anuluj transakcję
          </button>
        </section>
      )}

      {view.kind === "scan" && (
        <section className="stack">
          <QrScanner
            key={scanKey}
            hint="Zeskanuj kod z telefonu klienta"
            onScan={(text) => void onReceiptScanned(text)}
          />
          {action.busy && <p className="muted center">Weryfikuję podpisy offline…</p>}
          {action.error && (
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
          )}
          <button type="button" className="btn btn-secondary btn-block" onClick={showPendingRequest}>
            Wróć do kodu sklepu
          </button>
        </section>
      )}

      {activated && view.kind === "form" && state && (() => {
        const forkCount = state.crdt.wallets.filter((w) => (w.flags & FLAG_FORK_DETECTED) !== 0).length;
        return (
        <>
          <section className="card stack">
            <p className="card-title-muted">Stan lokalny terminala</p>
            <div className="stats">
              <div className={state.crdt.wallets.length === 0 ? "stat-zero" : ""}>
                <span className="stat-value">{state.crdt.wallets.length}</span>
                <span className="stat-label">portfeli w CRDT</span>
              </div>
              <div className={forkCount > 0 ? "stat-danger" : "stat-zero"}>
                <span className="stat-value">{forkCount}</span>
                <span className="stat-label">z flagą FORK</span>
              </div>
              <div className={state.crdt.rxNullifiers.length === 0 ? "stat-zero" : ""}>
                <span className="stat-value">{state.crdt.rxNullifiers.length}</span>
                <span className="stat-label">zużytych e-Recept</span>
              </div>
              <div className={unsynced.length > 0 ? "stat-warn" : "stat-zero"}>
                <span className="stat-value">{unsynced.length}</span>
                <span className="stat-label">do synchronizacji</span>
              </div>
            </div>
            {flowEntries.length > 0 && (
              <div>
                <p className="muted small">Przejścia klientów między dzielnicami (anonimowe):</p>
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
              {syncing ? "Synchronizuję…" : online ? "Synchronizuj z Centralą" : "Synchronizacja po powrocie sieci"}
            </button>
            {autoSync && (
              <p className={`small ${autoSync.ok ? "muted" : "text-warning"}`} role="status">
                {autoSync.ok
                  ? `Zsynchronizowano automatycznie o ${formatTime(autoSync.atMs)}`
                  : `Automatyczna synchronizacja: próba o ${formatTime(autoSync.atMs)} nieudana, ponowię`}
              </p>
            )}
            {syncResult && (
              <p className="banner banner-success">
                Zsynchronizowano: przyjęte {syncResult.acceptedReceipts}, duplikaty {syncResult.duplicateIgnored},
                odrzucone {syncResult.invalidRejected}, nowe forki {syncResult.newForksDetected}, klony e-Recept{" "}
                {syncResult.newRxClonesDetected}
              </p>
            )}
          </section>

          <section className="card">
            {log.length === 0 ? (
              <div className="section-head">
                <p className="card-title-muted">Rejestr rozliczeniowy ({log.length})</p>
                <span className="muted small">Brak transakcji.</span>
              </div>
            ) : (
              <>
                <p className="card-title-muted">Rejestr rozliczeniowy ({log.length})</p>
                <table className="log-table">
                  <thead>
                    <tr>
                      <th>Godz.</th>
                      <th>Kwota</th>
                      <th>Kat.</th>
                      <th>Status</th>
                      <th>Sync</th>
                    </tr>
                  </thead>
                  <tbody>
                    {log.map((e) => (
                      <tr key={e.id} className={e.status === "FORK_REJECTED" ? "row-danger" : ""}>
                        <td>{formatTime(e.createdAtMs)}</td>
                        <td>{formatPln(e.amountGrosze)}</td>
                        <td>{categoryLabel(e.category)}</td>
                        <td>{e.status === "ACCEPTED" ? "✓" : (e.errorCode ?? "ODRZUCONO")}</td>
                        <td>{e.synced ? "✓" : "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
            {demo && (
              <button
                type="button"
                className="btn btn-ghost btn-compact"
                disabled={action.busy}
                onClick={() => void reset()}
              >
                Reset punktu (demo)
              </button>
            )}
          </section>
        </>
        );
      })()}
    </div>
  );
}
