// Panel Sztabu Kryzysowego — Rozliczenia punktów sprzedaży.
import type { TelemetryDashboardResponse } from "@mtarcza/core";
import { t } from "../../lib/i18n";
import { formatPln } from "./shared";

export function Settlements({ data }: { data: TelemetryDashboardResponse }) {
  return (
    <section className="dash-card" aria-label={t("Rozliczenia sklepów", "Shop settlements")}>
      <h2>{t("Rozliczenia sklepów", "Shop settlements")}</h2>
      <p className="dash-muted dash-small">
        {t(
          "Przyjęte paragony offline podlegają wypłacie. Podwójne wydania pokrywa fundusz gwarancyjny.",
          "Accepted offline receipts are paid out. Double spending is covered by the guarantee fund.",
        )}
      </p>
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
    </section>
  );
}
