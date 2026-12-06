// Panel Sztabu Kryzysowego (moduł 19) — GET /api/dashboard/telemetry.
// Czysty CSS (zero bibliotek wykresów). Ostatni odczyt jest cache'owany w localStorage,
// więc panel otwiera się także offline (z oznaczeniem wieku danych).
import { useCallback, useEffect, useMemo, useState } from "react";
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
import "./DashboardPage.css";

const CACHE_KEY = "mtarcza.dashboard.lastTelemetry";
const REFRESH_MS = 5000;

/** Kolejność i kolory kategorii są stałe (kolor = kategoria, nigdy ranga). Paleta zwalidowana na #000. */
const CATEGORIES: Array<{ id: number; label: string; slot: number }> = [
  { id: ProductCategory.CATEGORY_WATER, label: "Woda", slot: 1 },
  { id: ProductCategory.CATEGORY_FOOD, label: "Żywność", slot: 2 },
  { id: ProductCategory.CATEGORY_MEDICINE, label: "Leki", slot: 3 },
  { id: ProductCategory.CATEGORY_PRESCRIPTION, label: "e-Recepty", slot: 4 },
];

const pln = new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatPln = (grosze: number) => `${pln.format(grosze / 100)} PLN`;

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

async function staffFetch<T>(
  token: string,
  path: string,
  method: "GET" | "POST" = "GET",
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = { authorization: `Bearer ${token}` };
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(path, {
    method,
    cache: "no-store",
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) throw new UnauthorizedError();
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

const fetchTelemetry = (token: string) => staffFetch<TelemetryDashboardResponse>(token, "/api/dashboard/telemetry");

export function DashboardPage() {
  const [token, setToken] = useState<string | null>(readToken);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);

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
          ? "Nieprawidłowy kod dostępu"
          : navigator.onLine
            ? `Centrala niedostępna (${err instanceof Error ? err.message : String(err)})`
            : "Logowanie wymaga połączenia z Centralą",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dash">
      <form className="dash-login" onSubmit={(e) => void submit(e)}>
        <h1>Sztab kryzysowy</h1>
        <p className="dash-muted">Panel tylko dla pracowników sztabu. Podaj kod dostępu otrzymany od operatora Centrali.</p>
        <label htmlFor="staff-token">Kod dostępu</label>
        <input
          id="staff-token"
          type="password"
          autoComplete="current-password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoFocus
        />
        {error && (
          <p className="dash-banner" role="alert">
            <span aria-hidden="true">⚠</span> {error}
          </p>
        )}
        <button type="submit" className="dash-btn" disabled={busy || !value.trim()}>
          {busy ? "Sprawdzam…" : "Zaloguj"}
        </button>
      </form>
    </div>
  );
}

function Dashboard({ token, onLogout }: { token: string; onLogout: (notice?: string | null) => void }) {
  const [cached, setCached] = useState<Cached | null>(readCache);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const next: Cached = { data: await fetchTelemetry(token), fetchedAtMs: Date.now() };
      localStorage.setItem(CACHE_KEY, JSON.stringify(next));
      setCached(next);
      setError(null);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onLogout("Sesja wygasła albo kod dostępu został zmieniony — zaloguj się ponownie");
        return;
      }
      setError(
        navigator.onLine
          ? `Centrala niedostępna (${err instanceof Error ? err.message : String(err)})`
          : "Brak sieci — pokazuję ostatni zapisany obraz sytuacji",
      );
    } finally {
      setLoading(false);
    }
  }, [token, onLogout]);

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => {
      if (navigator.onLine && document.visibilityState === "visible") void refresh();
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [refresh]);

  const data = cached?.data;

  const resetDemo = async () => {
    if (
      !window.confirm(
        "Wyczyścić wszystkie transakcje, alerty i certyfikaty obywateli? (Aktywowane terminale zostają zachowane.)",
      )
    ) {
      return;
    }
    setLoading(true);
    try {
      await staffFetch<DemoResetResponse>(token, "/api/admin/demo/reset", "POST", { resetMerchants: false });
      await refresh();
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onLogout("Sesja wygasła — zaloguj się ponownie");
        return;
      }
      setError(err instanceof Error ? err.message : String(err));
      setLoading(false);
    }
  };

  return (
    <div className="dash">
      <header className="dash-head">
        <div>
          <h1>Sztab kryzysowy</h1>
          <p className="dash-muted">
            {cached
              ? `Dane z ${new Date(cached.fetchedAtMs).toLocaleTimeString("pl-PL")} · odświeżanie co ${REFRESH_MS / 1000} s`
              : "Brak danych — czekam na pierwszą synchronizację terminali"}
          </p>
        </div>
        <div className="dash-actions">
          <button type="button" className="dash-btn" disabled={loading} onClick={() => void refresh()}>
            {loading ? "Odświeżam…" : "Odśwież"}
          </button>
          <button type="button" className="dash-btn dash-btn-secondary" disabled={loading} onClick={() => void resetDemo()}>
            Reset demo
          </button>
          <button type="button" className="dash-btn dash-btn-secondary" onClick={() => onLogout()}>
            Wyloguj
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
    <section className="dash-kpis" aria-label="Podsumowanie">
      <div className="dash-kpi">
        <span className="dash-kpi-value">{formatPln(settled)}</span>
        <span className="dash-kpi-label">do wypłaty sklepom ({txCount} transakcji)</span>
      </div>
      <div className={`dash-kpi ${guaranteed > 0 ? "dash-kpi-critical" : ""}`}>
        <span className="dash-kpi-value">{formatPln(guaranteed)}</span>
        <span className="dash-kpi-label">pokrywa fundusz gwarancyjny — do windykacji od oszustów</span>
      </div>
      <div className={`dash-kpi ${fraudWallets > 0 ? "dash-kpi-critical" : ""}`}>
        <span className="dash-kpi-value">
          {fraudWallets > 0 && <span aria-hidden="true">⛔ </span>}
          {fraudWallets}
        </span>
        <span className="dash-kpi-label">
          {fraudWallets === 1 ? "portfel" : "portfeli"} z podwójnym wydaniem ({data.detectedForks.length}{" "}
          {data.detectedForks.length === 1 ? "próba" : "prób"})
        </span>
      </div>
      <div className={`dash-kpi ${data.rxClones.length > 0 ? "dash-kpi-critical" : ""}`}>
        <span className="dash-kpi-value">
          {data.rxClones.length > 0 && <span aria-hidden="true">⛔ </span>}
          {data.rxClones.length}
        </span>
        <span className="dash-kpi-label">sklonowanych e-Recept</span>
      </div>
    </section>
  );
}

function Alerts({ data }: { data: TelemetryDashboardResponse }) {
  // Jedna karta na portfel: jeden oszust = jeden incydent z listą wszystkich prób.
  const byWallet = useMemo(() => {
    const groups = new Map<string, TelemetryDashboardResponse["detectedForks"]>();
    for (const f of data.detectedForks) groups.set(f.walletId, [...(groups.get(f.walletId) ?? []), f]);
    return [...groups.values()];
  }, [data.detectedForks]);

  if (byWallet.length === 0 && data.rxClones.length === 0) {
    return (
      <section className="dash-card">
        <h2>Alerty</h2>
        <p className="dash-ok">✓ Brak wykrytych nadużyć</p>
      </section>
    );
  }
  return (
    <section className="dash-card" aria-label="Alerty">
      <h2>Alerty</h2>
      <ul className="dash-alerts">
        {byWallet.map((forks) => {
          const first = forks[0]!;
          return (
            <li key={`fork-${first.walletId}`} className="dash-alert">
              <p className="dash-alert-title">
                <span className="dash-status"><span aria-hidden="true">⛔</span> KRYTYCZNE</span> Podwójne wydanie — {first.displayName}
              </p>
              <p>
                Konto do windykacji: <strong className="dash-mono">{first.bankAccountId}</strong> · portfel{" "}
                <span className="dash-mono">{first.walletId.slice(0, 16)}…</span>
              </p>
              <ul className="dash-attempts">
                {forks.map((f) => (
                  <li key={f.id}>
                    tx_seq {f.conflictingSeq}: najpierw <strong>{f.merchantA}</strong>, potem ponownie w{" "}
                    <strong>{f.merchantB}</strong> · {formatPln(f.amountGrosze)}
                    <details>
                      <summary>Dowód: 2 paragony podpisane kluczem urządzenia</summary>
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
              <span className="dash-status"><span aria-hidden="true">⛔</span> KRYTYCZNE</span> Sklonowana e-Recepta
            </p>
            <p>
              Najpierw <strong>{c.merchantA}</strong>, potem ponownie w <strong>{c.merchantB}</strong> · ślepy hash{" "}
              <span className="dash-mono">{c.rxNullifierHex}</span> (bez danych pacjenta)
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Słupki poziome: liczba wydań per kategoria, pogrupowane po dzielnicy. Długość = liczba transakcji. */
function ConsumptionChart({ data }: { data: TelemetryDashboardResponse }) {
  const [hover, setHover] = useState<string | null>(null);
  const districts = useMemo(() => {
    const byDistrict = new Map<number, { name: string; rows: TelemetryDashboardResponse["districtConsumption"] }>();
    for (const row of data.districtConsumption) {
      const d = byDistrict.get(row.districtId) ?? { name: row.districtName, rows: [] };
      d.rows.push(row);
      byDistrict.set(row.districtId, d);
    }
    return [...byDistrict.entries()].sort(([a], [b]) => a - b).map(([, d]) => d);
  }, [data.districtConsumption]);
  const max = Math.max(1, ...data.districtConsumption.map((r) => r.txCount));

  return (
    <section className="dash-card" aria-label="Zużycie per dzielnica">
      <h2>Wydane towary per dzielnica</h2>
      <p className="dash-muted dash-small">Liczba rozliczonych transakcji (długość słupka) · kwota</p>
      <ul className="dash-legend" aria-label="Legenda">
        {CATEGORIES.map((c) => (
          <li key={c.id}>
            <span className={`dash-swatch dash-s${c.slot}`} aria-hidden="true" />
            {c.label}
          </li>
        ))}
      </ul>
      {districts.length === 0 ? (
        <p className="dash-muted">Brak zsynchronizowanych transakcji.</p>
      ) : (
        districts.map((d) => (
          <div key={d.name} className="dash-group">
            <p className="dash-group-title">{d.name}</p>
            {CATEGORIES.map((c) => {
              const row = d.rows.find((r) => r.category === c.id);
              const count = row?.txCount ?? 0;
              const key = `${d.name}-${c.id}`;
              const label = `${d.name}, ${c.label}: ${count} transakcji, ${formatPln(row?.totalGrosze ?? 0)}`;
              return (
                <div
                  key={key}
                  className={`dash-bar-row ${hover === key ? "is-hover" : ""}`}
                  onMouseEnter={() => setHover(key)}
                  onMouseLeave={() => setHover(null)}
                  title={label}
                  aria-label={label}
                  role="img"
                >
                  <span className="dash-bar-label">{c.label}</span>
                  <span className="dash-bar-track">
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
    <section className="dash-card" aria-label="Przepływy ludności">
      <h2>Przepływy ludności</h2>
      <p className="dash-muted dash-small">
        Anonimowe 1-skokowe przejścia klientów między dzielnicami (bez identyfikatorów portfeli)
      </p>
      {data.districtFlows.length === 0 ? (
        <p className="dash-muted">Brak zarejestrowanych przejść.</p>
      ) : (
        <table className="dash-table">
          <thead>
            <tr>
              <th>Skąd</th>
              <th aria-hidden="true" />
              <th>Dokąd</th>
              <th className="dash-num">Przejścia</th>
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
      )}
    </section>
  );
}

function Settlements({ data }: { data: TelemetryDashboardResponse }) {
  return (
    <section className="dash-card" aria-label="Rozliczenia sklepów">
      <h2>Rozliczenia sklepów</h2>
      <p className="dash-muted dash-small">
        Każdy paragon przyjęty offline jest wypłacany. Przy podwójnym wydaniu kwotę pokrywa fundusz gwarancyjny,
        a Centrala ściąga ją z konta oszusta. Paragony odrzucone offline przez terminal idą wyłącznie do audytu.
      </p>
      <table className="dash-table">
        <thead>
          <tr>
            <th>Punkt</th>
            <th>Dzielnica</th>
            <th className="dash-num">Transakcje</th>
            <th className="dash-num">Do wypłaty</th>
            <th className="dash-num">w tym z funduszu</th>
            <th className="dash-num">Odrzucone offline</th>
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
    </section>
  );
}

// ---------------------------------------------------------------------------

const timeFmt = (sec: number) =>
  new Date(sec * 1000).toLocaleString("pl-PL", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Aktywacja terminali: sztab wydaje jednorazowy kod, kasjer wpisuje go w widoku Terminala. */
function Terminals({ token, onUnauthorized }: { token: string; onUnauthorized: (notice?: string | null) => void }) {
  const [merchants, setMerchants] = useState<AdminMerchantStatus[] | null>(null);
  const [codes, setCodes] = useState<Record<number, ActivationCodeResponse>>({});
  const [error, setError] = useState<string | null>(null);

  const handle = useCallback(
    (err: unknown) => {
      if (err instanceof UnauthorizedError) onUnauthorized("Sesja wygasła — zaloguj się ponownie");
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
    if (
      m.enrolledAtSec !== null &&
      !window.confirm(
        `Punkt „${m.name}” ma aktywny terminal. Nowa aktywacja odetnie obecny telefon (jego niezsynchronizowane paragony nie zostaną rozliczone). Kontynuować?`,
      )
    ) {
      return;
    }
    try {
      const code = await staffFetch<ActivationCodeResponse>(token, `/api/admin/merchants/${m.merchantId}/activation-code`, "POST");
      setCodes((c) => ({ ...c, [m.merchantId]: code }));
      await load();
    } catch (err) {
      handle(err);
    }
  };

  const issueBatchCodes = async () => {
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
    }
  };

  const hasInactive = merchants?.some((m) => m.enrolledAtSec === null) ?? false;

  return (
    <section className="dash-card" aria-label="Terminale">
      <h2>Terminale</h2>
      <p className="dash-muted dash-small">
        Punkt przyjmuje płatności dopiero po aktywacji terminala. Wygeneruj jednorazowy kod (ważny 24 h) i przekaż go
        kasjerowi: wpisuje go w widoku Terminal, a telefon rejestruje w Centrali własny klucz podpisu. Klienci pobierają
        listę aktywnych terminali razem z certyfikatem, więc aktywuj punkty przed wydawaniem certyfikatów.
      </p>
      {hasInactive && (
        <p className="dash-batch-row">
          <button type="button" className="dash-btn dash-btn-small" onClick={() => void issueBatchCodes()}>
            Wygeneruj kody dla wszystkich nieaktywnych
          </button>
        </p>
      )}
      {error && (
        <p className="dash-banner" role="status">
          <span aria-hidden="true">⚠</span> {error}
        </p>
      )}
      {merchants && (
        <table className="dash-table">
          <thead>
            <tr>
              <th>Punkt</th>
              <th>Dzielnica</th>
              <th>Stan</th>
              <th>Kod aktywacyjny</th>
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
                      <span className="dash-ok">● aktywny od {timeFmt(m.enrolledAtSec)}</span>
                    ) : (
                      <span className="dash-muted">○ nieaktywny</span>
                    )}
                  </td>
                  <td>
                    {codeValid ? (
                      <span className="dash-code" aria-label={`Kod aktywacyjny ${m.name}`}>
                        {code.activationCode}
                      </span>
                    ) : m.activationCodeExpiresAtSec !== null ? (
                      <span className="dash-muted dash-small">kod wydany, ważny do {timeFmt(m.activationCodeExpiresAtSec)} </span>
                    ) : null}{" "}
                    <button type="button" className="dash-btn dash-btn-small" onClick={() => void issueCode(m)}>
                      {m.enrolledAtSec !== null ? "Nowy kod (zmiana telefonu)" : "Wygeneruj kod"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
