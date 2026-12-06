// Panel Sztabu Kryzysowego — Kafelki KPI: obroty, fundusz gwarancyjny, alerty.
import type { TelemetryDashboardResponse } from "@mtarcza/core";
import { getLang, t } from "../../lib/i18n";
import { formatPln } from "./shared";

export function Kpis({ data }: { data: TelemetryDashboardResponse }) {
  const settled = data.settlements.reduce((s, m) => s + m.totalGrosze, 0);
  const txCount = data.settlements.reduce((s, m) => s + m.txCount, 0);
  const guaranteed = data.settlements.reduce((s, m) => s + m.fundGuaranteedGrosze, 0);
  const fraudWallets = new Set(data.detectedForks.map((f) => f.walletId)).size;
  return (
    <section className="dash-kpis" aria-label={t("Podsumowanie", "Summary")}>
      <div className="dash-kpi">
        <span className="dash-kpi-value">{formatPln(settled)}</span>
        <span className="dash-kpi-label">
          {t(`do wypłaty sklepom (${txCount} transakcji)`, `to pay out to shops (${txCount} transactions)`)}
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
          {getLang() === "en"
            ? `${fraudWallets === 1 ? "wallet" : "wallets"} with double spending (${data.detectedForks.length} ${
                data.detectedForks.length === 1 ? "attempt" : "attempts"
              })`
            : `${fraudWallets === 1 ? "portfel" : "portfeli"} z podwójnym wydaniem (${data.detectedForks.length} ${
                data.detectedForks.length === 1 ? "próba" : "prób"
              })`}
        </span>
      </div>
      <div className={`dash-kpi ${data.rxClones.length > 0 ? "dash-kpi-critical" : ""}`}>
        <span className="dash-kpi-value">
          {data.rxClones.length > 0 && <span aria-hidden="true">⛔ </span>}
          {data.rxClones.length}
        </span>
        <span className="dash-kpi-label">{t("sklonowanych e-Recept", "cloned e-Prescriptions")}</span>
      </div>
    </section>
  );
}
