// Panel Sztabu Kryzysowego — Logowanie tokenem sztabu.
import { useState } from "react";
import type { TelemetryDashboardResponse } from "@mtarcza/core";
import { t } from "../../lib/i18n";
import { UnauthorizedError, fetchTelemetry } from "./shared";

export function StaffLogin({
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
          onChange={(e) => setValue(e.target.value)}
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
