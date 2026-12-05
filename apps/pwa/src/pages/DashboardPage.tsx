// Panel Sztabu Kryzysowego (moduł 19) — GET /api/dashboard/telemetry.
// Czysty CSS (zero bibliotek wykresów). Ostatni odczyt jest cache'owany w localStorage,
// więc panel otwiera się także offline (z oznaczeniem wieku danych).
import { useCallback, useEffect, useMemo, useState } from "react";
import { ProductCategory, type TelemetryDashboardResponse } from "@mtarcza/core";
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

export function DashboardPage() {
  const [cached, setCached] = useState<Cached | null>(readCache);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/dashboard/telemetry", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const next: Cached = { data: (await res.json()) as TelemetryDashboardResponse, fetchedAtMs: Date.now() };
      localStorage.setItem(CACHE_KEY, JSON.stringify(next));
      setCached(next);
      setError(null);
    } catch (err) {
      setError(
        navigator.onLine
          ? `Centrala niedostępna (${err instanceof Error ? err.message : String(err)})`
          : "Brak sieci — pokazuję ostatni zapisany obraz sytuacji",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => {
      if (navigator.onLine && document.visibilityState === "visible") void refresh();
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [refresh]);

  const data = cached?.data;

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
        <button type="button" className="dash-btn" disabled={loading} onClick={() => void refresh()}>
          {loading ? "Odświeżam…" : "Odśwież"}
        </button>
      </header>

      {error && (
        <p className="dash-banner" role="status">
          ⚠ {error}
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
    </div>
  );
}

// ---------------------------------------------------------------------------

function Kpis({ data }: { data: TelemetryDashboardResponse }) {
  const settled = data.settlements.reduce((s, m) => s + m.totalGrosze, 0);
  const txCount = data.settlements.reduce((s, m) => s + m.txCount, 0);
  const activeShops = data.settlements.filter((m) => m.txCount > 0).length;
  return (
    <section className="dash-kpis" aria-label="Podsumowanie">
      <div className="dash-kpi">
        <span className="dash-kpi-value">{formatPln(settled)}</span>
        <span className="dash-kpi-label">do wypłaty sklepom ({txCount} transakcji)</span>
      </div>
      <div className="dash-kpi">
        <span className="dash-kpi-value">
          {activeShops}/{data.settlements.length}
        </span>
        <span className="dash-kpi-label">punktów z rozliczeniami</span>
      </div>
      <div className={`dash-kpi ${data.detectedForks.length > 0 ? "dash-kpi-critical" : ""}`}>
        <span className="dash-kpi-value">
          {data.detectedForks.length > 0 && <span aria-hidden="true">⛔ </span>}
          {data.detectedForks.length}
        </span>
        <span className="dash-kpi-label">wykrytych podwójnych wydań</span>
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
  if (data.detectedForks.length === 0 && data.rxClones.length === 0) {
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
        {data.detectedForks.map((f) => (
          <li key={`fork-${f.id}`} className="dash-alert">
            <p className="dash-alert-title">
              <span className="dash-status">⛔ KRYTYCZNE</span> Podwójne wydanie — {f.displayName}
            </p>
            <p>
              Konto do windykacji: <strong className="dash-mono">{f.bankAccountId}</strong> · portfel{" "}
              <span className="dash-mono">{f.walletId.slice(0, 16)}…</span> · tx_seq {f.conflictingSeq}
            </p>
            <p>
              {f.merchantA} ⇄ {f.merchantB}
            </p>
            <details>
              <summary>Dowód: 2 paragony podpisane kluczem urządzenia</summary>
              <p className="dash-mono dash-proof">A: {f.receiptAB64Url}</p>
              <p className="dash-mono dash-proof">B: {f.receiptBB64Url}</p>
            </details>
          </li>
        ))}
        {data.rxClones.map((c) => (
          <li key={`rx-${c.rxNullifierHex}`} className="dash-alert">
            <p className="dash-alert-title">
              <span className="dash-status">⛔ KRYTYCZNE</span> Sklonowana e-Recepta
            </p>
            <p>
              {c.merchantA} ⇄ {c.merchantB} · ślepy hash <span className="dash-mono">{c.rxNullifierHex}</span> (bez
              danych pacjenta)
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
        Wypłata z funduszu gwarancyjnego. W konflikcie wypłacany jest najwcześniejszy paragon, pozostałe idą do audytu.
      </p>
      <table className="dash-table">
        <thead>
          <tr>
            <th>Punkt</th>
            <th>Dzielnica</th>
            <th className="dash-num">Transakcje</th>
            <th className="dash-num">Do wypłaty</th>
          </tr>
        </thead>
        <tbody>
          {data.settlements.map((s) => (
            <tr key={s.merchantId} className={s.txCount === 0 ? "dash-row-idle" : ""}>
              <td>{s.merchantName}</td>
              <td>{s.districtName}</td>
              <td className="dash-num">{s.txCount}</td>
              <td className="dash-num">{formatPln(s.totalGrosze)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
