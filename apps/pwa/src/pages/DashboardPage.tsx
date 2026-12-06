// Panel Sztabu Kryzysowego (moduł 19) — GET /api/dashboard/telemetry.
// Czysty CSS (zero bibliotek wykresów). Ostatni odczyt jest cache'owany w localStorage,
// więc panel otwiera się także offline (z oznaczeniem wieku danych).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ProductCategory,
  type ActivationCodeResponse,
  type AdminMerchantsResponse,
  type AdminMerchantStatus,
  type BatchActivationCodesResponse,
  type DemoResetResponse,
  type TelemetryDashboardResponse,
} from "@mtarcza/core";
import { STAFF_TOKEN_KEY } from "../lib/roles";
import { useOnline } from "../lib/hooks";
import { getLang, locale, plural, t } from "../lib/i18n";
import "./DashboardPage.css";

const CACHE_KEY = "mtarcza.dashboard.lastTelemetry";
const REFRESH_MS = 5000;

/** Kolejność i kolory kategorii są stałe (kolor = kategoria, nigdy ranga). Paleta zwalidowana na #000. */
const CATEGORIES: Array<{ id: number; label: () => string; slot: number }> = [
  { id: ProductCategory.CATEGORY_WATER, label: () => t("Woda", "Water"), slot: 1 },
  { id: ProductCategory.CATEGORY_FOOD, label: () => t("Żywność", "Food"), slot: 2 },
  { id: ProductCategory.CATEGORY_MEDICINE, label: () => t("Leki", "Medicine"), slot: 3 },
  { id: ProductCategory.CATEGORY_PRESCRIPTION, label: () => t("e-Recepty", "e-Prescriptions"), slot: 4 },
];

const pln = {
  pl: new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  en: new Intl.NumberFormat("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
};
const formatPln = (grosze: number) => `${pln[getLang()].format(grosze / 100)} PLN`;

interface Cached {
  data: TelemetryDashboardResponse;
  fetchedAtMs: number;
}

function readCache(): Cached | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as Cached) : null;
  } catch {
    return null;
  }
}

/** Token sztabu tylko na czas sesji karty (rzutnik / laptop sztabu); zamknięcie karty = wylogowanie. */
const TOKEN_KEY = STAFF_TOKEN_KEY;

function readToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

class UnauthorizedError extends Error {}

class HttpStatusError extends Error {
  constructor(public readonly status: number) {
    super(`HTTP ${status}`);
  }
}

async function staffFetch<T>(
  token: string,
  path: string,
  method: "GET" | "POST" = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const headers: Record<string, string> = { authorization: `Bearer ${token}` };
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(path, {
    method,
    cache: "no-store",
    headers,
    signal,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) throw new UnauthorizedError();
  if (!res.ok) throw new HttpStatusError(res.status);
  return (await res.json()) as T;
}

const fetchTelemetry = (token: string, signal?: AbortSignal) =>
  staffFetch<TelemetryDashboardResponse>(token, "/api/dashboard/telemetry", "GET", undefined, signal);

export function DashboardPage() {
  const [token, setToken] = useState<string | null>(readToken);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!token) localStorage.removeItem(CACHE_KEY);
  }, [token]);

  const login = (next: string, data: TelemetryDashboardResponse) => {
    sessionStorage.setItem(TOKEN_KEY, next);
    localStorage.setItem(CACHE_KEY, JSON.stringify({ data, fetchedAtMs: Date.now() } satisfies Cached));
    setLoginNotice(null);
    setToken(next);
  };
  const logout = useCallback((notice: string | null = null) => {
    // Obraz sytuacji zawiera konta bankowe: nie zostaje na urządzeniu po wylogowaniu.
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(CACHE_KEY);
    setLoginNotice(notice);
    setToken(null);
  }, []);

  if (!token) return <StaffLogin notice={loginNotice} onLogin={login} />;
  return <Dashboard token={token} onLogout={logout} />;
}

function StaffLogin({
  notice,
  onLogin,
}: {
  notice: string | null;
  onLogin: (token: string, data: TelemetryDashboardResponse) => void;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(notice);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = value.trim();
    if (!candidate) return;
    setBusy(true);
    try {
      onLogin(candidate, await fetchTelemetry(candidate));
    } catch (err) {
      setError(
        err instanceof UnauthorizedError
          ? t("Nieprawidłowy kod dostępu", "Invalid access code")
          : navigator.onLine
            ? `${t("Centrala niedostępna", "Central server unavailable")} (${err instanceof Error ? err.message : String(err)})`
            : t("Logowanie wymaga połączenia z Centralą", "Signing in requires a connection to the central server"),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dash">
      <form className="dash-login" onSubmit={(e) => void submit(e)}>
        <span className="dash-eyebrow">
          <span className="wallet-flag" aria-hidden="true" /> mObywatel · mTarcza
        </span>
        <h1>{t("Sztab kryzysowy", "Crisis staff")}</h1>
        <p className="dash-muted">
          {t(
            "Panel tylko dla pracowników sztabu. Podaj kod dostępu otrzymany od operatora Centrali.",
            "For crisis staff only. Enter the access code you received from the central server operator.",
          )}
        </p>
        <label htmlFor="staff-token">{t("Kod dostępu", "Access code")}</label>
        <input
          id="staff-token"
          type="password"
          autoComplete="current-password"
          value={value}
          onChange={(e) => {
            setError(null);
            setValue(e.target.value);
          }}
          autoFocus
        />
        {error && (
          <p className="dash-banner" role="alert">
            <span aria-hidden="true">⚠</span> {error}
          </p>
        )}
        <button type="submit" className="dash-btn" disabled={busy || !value.trim()}>
          {busy ? t("Sprawdzam…", "Checking…") : t("Zaloguj", "Sign in")}
        </button>
      </form>
    </div>
  );
}

function Dashboard({ token, onLogout }: { token: string; onLogout: (notice?: string | null) => void }) {
  const [cached, setCached] = useState<Cached | null>(readCache);
  const [error, setError] = useState<string | null>(null);
  const [manualLoading, setManualLoading] = useState(false);
  const online = useOnline();
  const refreshAbortRef = useRef<AbortController | null>(null);

  const refresh = useCallback(
    async (mode: "manual" | "auto" = "manual") => {
      refreshAbortRef.current?.abort();
      const controller = new AbortController();
      refreshAbortRef.current = controller;
      if (mode === "manual") setManualLoading(true);
      try {
        const fetched = await fetchTelemetry(token, controller.signal);
        if (controller.signal.aborted) return;
        const next: Cached = { data: fetched, fetchedAtMs: Date.now() };
        localStorage.setItem(CACHE_KEY, JSON.stringify(next));
        setCached(next);
        setError(null);
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof UnauthorizedError) {
          onLogout(
            t(
              "Sesja wygasła albo kod dostępu został zmieniony — zaloguj się ponownie",
              "Session expired or the access code was changed — sign in again",
            ),
          );
          return;
        }
        setError(
          navigator.onLine
            ? `${t("Centrala niedostępna", "Central server unavailable")} (${err instanceof Error ? err.message : String(err)})`
            : t("Brak sieci — pokazuję ostatni zapisany obraz sytuacji", "No network — showing the last saved situation picture"),
        );
      } finally {
        if (refreshAbortRef.current === controller) refreshAbortRef.current = null;
        if (mode === "manual") setManualLoading(false);
      }
    },
    [token, onLogout],
  );

  useEffect(() => {
    void refresh("auto");
    const id = window.setInterval(() => {
      if (navigator.onLine && document.visibilityState === "visible") void refresh("auto");
    }, REFRESH_MS);
    return () => {
      window.clearInterval(id);
      refreshAbortRef.current?.abort();
    };
  }, [refresh]);

  const data = cached?.data;

  const resetDemo = async () => {
    if (
      !window.confirm(
        t(
          "Wyczyścić wszystkie transakcje, alerty i certyfikaty obywateli? (Aktywowane terminale zostają zachowane.)",
          "Clear all transactions, alerts, and citizen certificates? (Activated terminals remain kept.)",
        ),
      )
    ) {
      return;
    }
    refreshAbortRef.current?.abort();
    setManualLoading(true);
    try {
      await staffFetch<DemoResetResponse>(token, "/api/admin/demo/reset", "POST", { resetMerchants: false });
      await refresh("manual");
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onLogout(t("Sesja wygasła — zaloguj się ponownie", "Session expired — sign in again"));
        return;
      }
      if (err instanceof HttpStatusError && err.status === 403) {
        setError(
          t(
            "Reset demo jest wyłączony na serwerze produkcyjnym (NODE_ENV=production).",
            "Demo reset is disabled on a production server (NODE_ENV=production).",
          ),
        );
        setManualLoading(false);
        return;
      }
      setError(err instanceof Error ? err.message : String(err));
      setManualLoading(false);
    }
  };

  return (
    <div className="dash">
      <header className="dash-head">
        <div>
          <h1>{t("Sztab kryzysowy", "Crisis staff")}</h1>
          <p className="dash-muted">
            {cached
              ? online
                ? t(
                    `Dane z ${new Date(cached.fetchedAtMs).toLocaleString(locale())} · odświeżanie co ${REFRESH_MS / 1000} s`,
                    `Data from ${new Date(cached.fetchedAtMs).toLocaleString(locale())} · refreshing every ${REFRESH_MS / 1000} s`,
                  )
                : t(
                    `Dane z ${new Date(cached.fetchedAtMs).toLocaleString(locale())} · tryb offline (odświeżanie wstrzymane)`,
                    `Data from ${new Date(cached.fetchedAtMs).toLocaleString(locale())} · offline (auto-refresh paused)`,
                  )
              : t("Brak danych — czekam na pierwszą synchronizację terminali", "No data — waiting for the first terminal sync")}
          </p>
        </div>
        <div className="dash-actions">
          <button type="button" className="dash-btn" disabled={manualLoading} onClick={() => void refresh("manual")}>
            {manualLoading ? t("Odświeżam…", "Refreshing…") : t("Odśwież", "Refresh")}
          </button>
          <button
            type="button"
            className="dash-btn dash-btn-secondary"
            data-action="logout"
            onClick={() => {
              refreshAbortRef.current?.abort();
              onLogout();
            }}
          >
            {t("Wyloguj", "Sign out")}
          </button>
          <button type="button" className="dash-btn dash-btn-danger" disabled={manualLoading} onClick={() => void resetDemo()}>
            Reset demo
          </button>
        </div>
      </header>

      {error && (
        <p className="dash-banner" role="status">
          <span aria-hidden="true">⚠</span> {error}
        </p>
      )}

      {data && (
        <>
          <Kpis data={data} />
          <Alerts data={data} />
          <div className="dash-grid">
            <ConsumptionChart data={data} />
            <Flows data={data} />
          </div>
          <Settlements data={data} />
        </>
      )}
      <Terminals token={token} onUnauthorized={onLogout} />
    </div>
  );
}

// ---------------------------------------------------------------------------

function Kpis({ data }: { data: TelemetryDashboardResponse }) {
  const settled = data.settlements.reduce((s, m) => s + m.totalGrosze, 0);
  const txCount = data.settlements.reduce((s, m) => s + m.txCount, 0);
  const guaranteed = data.settlements.reduce((s, m) => s + m.fundGuaranteedGrosze, 0);
  const fraudWallets = new Set(data.detectedForks.map((f) => f.walletId)).size;
  return (
    <section className="dash-kpis" aria-label={t("Podsumowanie", "Summary")}>
      <div className="dash-kpi">
        <span className="dash-kpi-value">{formatPln(settled)}</span>
        <span className="dash-kpi-label">
          {t("do wypłaty sklepom", "to pay out to shops")} ({txCount}{" "}
          {plural(txCount, "transakcja", "transakcje", "transakcji", "transaction", "transactions")})
        </span>
      </div>
      <div className={`dash-kpi ${guaranteed > 0 ? "dash-kpi-critical" : ""}`}>
        <span className="dash-kpi-value">{formatPln(guaranteed)}</span>
        <span className="dash-kpi-label">
          {t(
            "pokrywa fundusz gwarancyjny — do windykacji od oszustów",
            "covered by the guarantee fund — to be recovered from fraudsters",
          )}
        </span>
      </div>
      <div className={`dash-kpi ${fraudWallets > 0 ? "dash-kpi-critical" : ""}`}>
        <span className="dash-kpi-value">
          {fraudWallets > 0 && <span aria-hidden="true">⛔ </span>}
          {fraudWallets}
        </span>
        <span className="dash-kpi-label">
          {`${plural(fraudWallets, "portfel", "portfele", "portfeli", "wallet", "wallets")} ${t(
            "z podwójnym wydaniem",
            "with double spending",
          )} (${data.detectedForks.length} ${plural(data.detectedForks.length, "próba", "próby", "prób", "attempt", "attempts")})`}
        </span>
      </div>
      <div className={`dash-kpi ${data.rxClones.length > 0 ? "dash-kpi-critical" : ""}`}>
        <span className="dash-kpi-value">
          {data.rxClones.length > 0 && <span aria-hidden="true">⛔ </span>}
          {data.rxClones.length}
        </span>
        <span className="dash-kpi-label">
          {plural(
            data.rxClones.length,
            "sklonowana e-Recepta",
            "sklonowane e-Recepty",
            "sklonowanych e-Recept",
            "cloned e-Prescription",
            "cloned e-Prescriptions",
          )}
        </span>
      </div>
    </section>
  );
}

function Alerts({ data }: { data: TelemetryDashboardResponse }) {
  // Jedna karta na portfel: jeden oszust = jeden incydent z listą wszystkich prób.
  const byWallet = useMemo(() => {
    const groups = new Map<string, TelemetryDashboardResponse["detectedForks"]>();
    for (const f of data.detectedForks) {
      let arr = groups.get(f.walletId);
      if (!arr) {
        arr = [];
        groups.set(f.walletId, arr);
      }
      arr.push(f);
    }
    return [...groups.values()];
  }, [data.detectedForks]);

  if (byWallet.length === 0 && data.rxClones.length === 0) {
    return (
      <section className="dash-card">
        <h2>{t("Alerty", "Alerts")}</h2>
        <p className="dash-ok">✓ {t("Brak wykrytych nadużyć", "No abuse detected")}</p>
      </section>
    );
  }
  return (
    <section className="dash-card" aria-label={t("Alerty", "Alerts")}>
      <h2>{t("Alerty", "Alerts")}</h2>
      <ul className="dash-alerts">
        {byWallet.map((forks) => {
          const first = forks[0]!;
          return (
            <li key={`fork-${first.walletId}`} className="dash-alert">
              <p className="dash-alert-title">
                <span className="dash-status">⛔ {t("KRYTYCZNE", "CRITICAL")}</span>{" "}
                {t("Podwójne wydanie", "Double spending")} — {first.displayName}
              </p>
              <p>
                {t("Konto do windykacji", "Account for recovery")}: <strong className="dash-mono">{first.bankAccountId}</strong> ·{" "}
                {t("portfel", "wallet")}{" "}
                <span className="dash-mono">{first.walletId.slice(0, 16)}…</span>
              </p>
              <ul className="dash-attempts">
                {forks.map((f) => (
                  <li key={f.id}>
                    tx_seq {f.conflictingSeq}: {t("najpierw", "first at")} <strong>{f.merchantA}</strong>,{" "}
                    {t("potem ponownie w", "then again at")} <strong>{f.merchantB}</strong> · {formatPln(f.amountGrosze)}
                    <details>
                      <summary>{t("Dowód: 2 paragony podpisane kluczem urządzenia", "Evidence: 2 receipts signed with the device key")}</summary>
                      <p className="dash-mono dash-proof">A: {f.receiptAB64Url}</p>
                      <p className="dash-mono dash-proof">B: {f.receiptBB64Url}</p>
                    </details>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
        {data.rxClones.map((c) => (
          <li key={`rx-${c.rxNullifierHex}`} className="dash-alert">
            <p className="dash-alert-title">
              <span className="dash-status">⛔ {t("KRYTYCZNE", "CRITICAL")}</span>{" "}
              {t("Sklonowana e-Recepta", "Cloned e-Prescription")}
            </p>
            <p>
              {t("Najpierw", "First at")} <strong>{c.merchantA}</strong>, {t("potem ponownie w", "then again at")}{" "}
              <strong>{c.merchantB}</strong> · {t("ślepy hash", "blind hash")}{" "}
              <span className="dash-mono">{c.rxNullifierHex}</span> ({t("bez danych pacjenta", "no patient data")})
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Słupki poziome: liczba wydań per kategoria, pogrupowane po dzielnicy. Długość = liczba transakcji. */
function ConsumptionChart({ data }: { data: TelemetryDashboardResponse }) {
  const districts = useMemo(() => {
    const byDistrict = new Map<number, { districtId: number; name: string; rows: TelemetryDashboardResponse["districtConsumption"] }>();
    for (const row of data.districtConsumption) {
      let d = byDistrict.get(row.districtId);
      if (!d) {
        d = { districtId: row.districtId, name: row.districtName, rows: [] };
        byDistrict.set(row.districtId, d);
      }
      d.rows.push(row);
    }
    return [...byDistrict.entries()].sort(([a], [b]) => a - b).map(([, d]) => d);
  }, [data.districtConsumption]);
  const max = Math.max(1, ...data.districtConsumption.map((r) => r.txCount));

  return (
    <section className="dash-card" aria-label={t("Zużycie per dzielnica", "Consumption per district")}>
      <h2>{t("Wydane towary per dzielnica", "Goods handed out per district")}</h2>
      <p className="dash-muted dash-small">
        {t("Liczba rozliczonych transakcji (długość słupka) · kwota", "Number of settled transactions (bar length) · amount")}
      </p>
      <ul className="dash-legend" aria-label={t("Legenda", "Legend")}>
        {CATEGORIES.map((c) => (
          <li key={c.id}>
            <span className={`dash-swatch dash-s${c.slot}`} aria-hidden="true" />
            {c.label()}
          </li>
        ))}
      </ul>
      {districts.length === 0 ? (
        <p className="dash-muted">{t("Brak zsynchronizowanych transakcji.", "No synced transactions.")}</p>
      ) : (
        districts.map((d) => (
          <div key={d.districtId} className="dash-group">
            <p className="dash-group-title">{d.name}</p>
            {CATEGORIES.map((c) => {
              const row = d.rows.find((r) => r.category === c.id);
              const count = row?.txCount ?? 0;
              const key = `${d.districtId}-${c.id}`;
              const label = `${d.name}, ${c.label()}: ${count} ${plural(count, "transakcja", "transakcje", "transakcji", "transaction", "transactions")}, ${formatPln(row?.totalGrosze ?? 0)}`;
              return (
                <div key={key} className="dash-bar-row" title={label}>
                  <span className="dash-bar-label">{c.label()}</span>
                  <span className="dash-bar-track" aria-hidden="true">
                    {count > 0 && (
                      <span className={`dash-bar dash-s${c.slot}`} style={{ width: `${(count / max) * 100}%` }} />
                    )}
                  </span>
                  <span className="dash-bar-value">
                    {count}
                    {row && row.totalGrosze > 0 && <span className="dash-muted"> · {formatPln(row.totalGrosze)}</span>}
                  </span>
                </div>
              );
            })}
          </div>
        ))
      )}
    </section>
  );
}

function Flows({ data }: { data: TelemetryDashboardResponse }) {
  const max = Math.max(1, ...data.districtFlows.map((f) => f.crossingCount));
  return (
    <section className="dash-card" aria-label={t("Przepływy ludności", "Population flows")}>
      <h2>{t("Przepływy ludności", "Population flows")}</h2>
      <p className="dash-muted dash-small">
        {t(
          "Anonimowe 1-skokowe przejścia klientów między dzielnicami (bez identyfikatorów portfeli)",
          "Anonymous single-hop customer movements between districts (no wallet identifiers)",
        )}
      </p>
      {data.districtFlows.length === 0 ? (
        <p className="dash-muted">{t("Brak zarejestrowanych przejść.", "No movements recorded.")}</p>
      ) : (
        <div className="dash-table-scroll">
          <table className="dash-table">
            <thead>
              <tr>
                <th>{t("Skąd", "From")}</th>
                <th aria-hidden="true" />
                <th>{t("Dokąd", "To")}</th>
                <th className="dash-num">{t("Przejścia", "Movements")}</th>
              </tr>
            </thead>
            <tbody>
              {data.districtFlows.map((f) => (
                <tr key={`${f.fromDistrict}-${f.toDistrict}`}>
                  <td>{f.fromDistrict}</td>
                  <td aria-hidden="true">→</td>
                  <td>{f.toDistrict}</td>
                  <td className="dash-num">
                    <span className="dash-flow-bar" style={{ width: `${(f.crossingCount / max) * 64}px` }} />
                    {f.crossingCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Settlements({ data }: { data: TelemetryDashboardResponse }) {
  return (
    <section className="dash-card" aria-label={t("Rozliczenia sklepów", "Shop settlements")}>
      <h2>{t("Rozliczenia sklepów", "Shop settlements")}</h2>
      <p className="dash-muted dash-small">
        {t(
          "Przyjęte paragony offline podlegają wypłacie. Podwójne wydania pokrywa fundusz gwarancyjny.",
          "Accepted offline receipts are paid out. Double spending is covered by the guarantee fund.",
        )}
      </p>
      <div className="dash-table-scroll">
        <table className="dash-table">
          <thead>
            <tr>
              <th>{t("Punkt", "Point")}</th>
              <th>{t("Dzielnica", "District")}</th>
              <th className="dash-num">{t("Transakcje", "Transactions")}</th>
              <th className="dash-num">{t("Do wypłaty", "To pay out")}</th>
              <th className="dash-num">{t("w tym z funduszu", "of which from fund")}</th>
              <th className="dash-num">{t("Odrzucone offline", "Rejected offline")}</th>
            </tr>
          </thead>
          <tbody>
            {data.settlements.map((s) => (
              <tr key={s.merchantId} className={s.txCount === 0 && s.rejectedTxCount === 0 ? "dash-row-idle" : ""}>
                <td>{s.merchantName}</td>
                <td>{s.districtName}</td>
                <td className="dash-num">{s.txCount}</td>
                <td className="dash-num">{formatPln(s.totalGrosze)}</td>
                <td className="dash-num">{s.fundGuaranteedGrosze > 0 ? formatPln(s.fundGuaranteedGrosze) : "—"}</td>
                <td className="dash-num">{s.rejectedTxCount > 0 ? s.rejectedTxCount : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

const timeFmt = (sec: number) =>
  new Date(sec * 1000).toLocaleString(locale(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Aktywacja terminali: sztab wydaje jednorazowy kod, kasjer wpisuje go w widoku Terminala. */
function Terminals({ token, onUnauthorized }: { token: string; onUnauthorized: (notice?: string | null) => void }) {
  const [merchants, setMerchants] = useState<AdminMerchantStatus[] | null>(null);
  const [codes, setCodes] = useState<Record<number, ActivationCodeResponse>>({});
  const [busyIds, setBusyIds] = useState<Record<number, boolean>>({});
  const [batchBusy, setBatchBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const online = useOnline();

  const handle = useCallback(
    (err: unknown) => {
      if (err instanceof UnauthorizedError) onUnauthorized(t("Sesja wygasła — zaloguj się ponownie", "Session expired — sign in again"));
      else setError(err instanceof Error ? err.message : String(err));
    },
    [onUnauthorized],
  );

  const load = useCallback(async () => {
    try {
      setMerchants((await staffFetch<AdminMerchantsResponse>(token, "/api/admin/merchants")).merchants);
      setError(null);
    } catch (err) {
      if (navigator.onLine || err instanceof UnauthorizedError) handle(err);
    }
  }, [token, handle]);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => {
      if (navigator.onLine && document.visibilityState === "visible") void load();
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [load]);

  const issueCode = async (m: AdminMerchantStatus) => {
    if (busyIds[m.merchantId] || batchBusy) return;
    if (
      m.enrolledAtSec !== null &&
      !window.confirm(
        t(
          `Punkt „${m.name}” ma aktywny terminal. Nowa aktywacja odetnie obecny telefon (jego niezsynchronizowane paragony nie zostaną rozliczone). Kontynuować?`,
          `“${m.name}” has an active terminal. A new activation will cut off the current phone (its unsynced receipts will not be settled). Continue?`,
        ),
      )
    ) {
      return;
    }
    setBusyIds((b) => ({ ...b, [m.merchantId]: true }));
    try {
      const code = await staffFetch<ActivationCodeResponse>(token, `/api/admin/merchants/${m.merchantId}/activation-code`, "POST");
      setCodes((c) => ({ ...c, [m.merchantId]: code }));
      await load();
    } catch (err) {
      handle(err);
    } finally {
      setBusyIds((b) => ({ ...b, [m.merchantId]: false }));
    }
  };

  const issueBatchCodes = async () => {
    if (batchBusy) return;
    setBatchBusy(true);
    try {
      const res = await staffFetch<BatchActivationCodesResponse>(
        token,
        "/api/admin/merchants/activation-codes/batch",
        "POST",
        { onlyUnenrolled: true },
      );
      setCodes((prev) => {
        const next = { ...prev };
        for (const c of res.codes) next[c.merchantId] = c;
        return next;
      });
      await load();
    } catch (err) {
      handle(err);
    } finally {
      setBatchBusy(false);
    }
  };

  const hasInactive = merchants?.some((m) => m.enrolledAtSec === null) ?? false;

  return (
    <section className="dash-card" aria-label={t("Terminale", "Terminals")}>
      <h2>{t("Terminale", "Terminals")}</h2>
      <p className="dash-muted dash-small">
        {t(
          "Wygeneruj jednorazowy kod (24 h) i przekaż kasjerowi. Aktywuj punkty przed wydaniem certyfikatów klientom.",
          "Generate a one-time code (24 h) and give it to the cashier. Activate points before issuing certificates to customers.",
        )}
      </p>
      {hasInactive && (
        <p className="dash-batch-row">
          <button type="button" className="dash-btn dash-btn-small" disabled={batchBusy || !online} onClick={() => void issueBatchCodes()}>
            {t("Wygeneruj kody dla wszystkich nieaktywnych", "Generate codes for all inactive")}
          </button>
        </p>
      )}
      {error && (
        <p className="dash-banner" role="status">
          <span aria-hidden="true">⚠</span> {error}
        </p>
      )}
      {!merchants && !online && (
        <p className="dash-muted">
          {t("Brak połączenia z Centralą — lista terminali dostępna online.", "No connection to central server — terminal list available online.")}
        </p>
      )}
      {merchants && (
        <div className="dash-table-scroll">
          <table className="dash-table">
            <thead>
              <tr>
                <th>{t("Punkt", "Point")}</th>
                <th>{t("Dzielnica", "District")}</th>
                <th>{t("Stan", "Status")}</th>
                <th>{t("Kod aktywacyjny", "Activation code")}</th>
              </tr>
            </thead>
            <tbody>
              {merchants.map((m) => {
                const code = codes[m.merchantId];
                const codeValid = code && m.activationCodeExpiresAtSec !== null;
                return (
                  <tr key={m.merchantId} data-merchant-id={m.merchantId}>
                    <td>{m.name}</td>
                    <td>{m.districtName}</td>
                    <td>
                      {m.enrolledAtSec !== null ? (
                        <span className="dash-ok">
                          ● {t("aktywny od", "active since")} {timeFmt(m.enrolledAtSec)}
                        </span>
                      ) : (
                        <span className="dash-muted">○ {t("nieaktywny", "inactive")}</span>
                      )}
                    </td>
                    <td>
                      <div className="dash-cell-actions">
                        {codeValid ? (
                          <span className="dash-code" aria-label={`${t("Kod aktywacyjny", "Activation code")} ${m.name}`}>
                            {code.activationCode}
                          </span>
                        ) : m.activationCodeExpiresAtSec !== null ? (
                          <span className="dash-muted dash-small">
                            {t("kod wydany, ważny do", "code issued, valid until")} {timeFmt(m.activationCodeExpiresAtSec)}
                          </span>
                        ) : null}
                        <button
                          type="button"
                          className="dash-btn dash-btn-small"
                          disabled={Boolean(busyIds[m.merchantId]) || batchBusy || !online}
                          onClick={() => void issueCode(m)}
                        >
                          {m.enrolledAtSec !== null
                            ? t("Nowy kod (zmiana telefonu)", "New code (phone change)")
                            : t("Wygeneruj kod", "Generate code")}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
