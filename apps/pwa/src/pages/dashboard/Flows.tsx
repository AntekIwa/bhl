// Panel Sztabu Kryzysowego — Przepływy klientów między dzielnicami.
import type { TelemetryDashboardResponse } from "@mtarcza/core";
import { t } from "../../lib/i18n";

export function Flows({ data }: { data: TelemetryDashboardResponse }) {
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
      )}
    </section>
  );
}
