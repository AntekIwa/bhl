// Panel Sztabu Kryzysowego (moduł 19) — GET /api/dashboard/telemetry.
// Czysty CSS (zero bibliotek wykresów). Ostatni odczyt jest cache'owany w localStorage,
// więc panel otwiera się także offline (z oznaczeniem wieku danych).
// Części panelu są w ./dashboard/.
import { useCallback, useEffect, useState } from "react";
import type { DemoResetResponse, TelemetryDashboardResponse } from "@mtarcza/core";
import { locale, t } from "../lib/i18n";
import {
  CACHE_KEY,
  REFRESH_MS,
  TOKEN_KEY,
  UnauthorizedError,
  fetchTelemetry,
  readCache,
  readToken,
  staffFetch,
} from "./dashboard/shared";
import type { Cached } from "./dashboard/shared";
import { StaffLogin } from "./dashboard/StaffLogin";
import { Kpis } from "./dashboard/Kpis";
import { Alerts } from "./dashboard/Alerts";
import { ConsumptionChart } from "./dashboard/ConsumptionChart";
import { Flows } from "./dashboard/Flows";
import { Settlements } from "./dashboard/Settlements";
import { Terminals } from "./dashboard/Terminals";
import "./DashboardPage.css";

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
          : t(
              "Brak sieci — pokazuję ostatni zapisany obraz sytuacji",
              "No network — showing the last saved situation picture",
            ),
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
        t(
          "Wyczyścić wszystkie transakcje, alerty i certyfikaty obywateli? (Aktywowane terminale zostają zachowane.)",
          "Clear all transactions, alerts, and citizen certificates? (Activated terminals remain kept.)",
        ),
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
        onLogout(t("Sesja wygasła — zaloguj się ponownie", "Session expired — sign in again"));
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
          <h1>{t("Sztab kryzysowy", "Crisis staff")}</h1>
          <p className="dash-muted">
            {cached
              ? t(
                  `Dane z ${new Date(cached.fetchedAtMs).toLocaleTimeString(locale())} · odświeżanie co ${REFRESH_MS / 1000} s`,
                  `Data from ${new Date(cached.fetchedAtMs).toLocaleTimeString(locale())} · refreshing every ${REFRESH_MS / 1000} s`,
                )
              : t(
                  "Brak danych — czekam na pierwszą synchronizację terminali",
                  "No data — waiting for the first terminal sync",
                )}
          </p>
        </div>
        <div className="dash-actions">
          <button type="button" className="dash-btn" disabled={loading} onClick={() => void refresh()}>
            {loading ? t("Odświeżam…", "Refreshing…") : t("Odśwież", "Refresh")}
          </button>
          <button
            type="button"
            className="dash-btn dash-btn-secondary"
            disabled={loading}
            onClick={() => void resetDemo()}
          >
            Reset demo
          </button>
          <button type="button" className="dash-btn dash-btn-secondary" onClick={() => onLogout()}>
            {t("Wyloguj", "Sign out")}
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
