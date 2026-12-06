// Panel Sztabu Kryzysowego — Zużycie kategorii w dzielnicach (czysty CSS).
import { useMemo, useState } from "react";
import type { TelemetryDashboardResponse } from "@mtarcza/core";
import { t } from "../../lib/i18n";
import { CATEGORIES, formatPln } from "./shared";

export function ConsumptionChart({ data }: { data: TelemetryDashboardResponse }) {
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
    <section className="dash-card" aria-label={t("Zużycie per dzielnica", "Consumption per district")}>
      <h2>{t("Wydane towary per dzielnica", "Goods handed out per district")}</h2>
      <p className="dash-muted dash-small">
        {t(
          "Liczba rozliczonych transakcji (długość słupka) · kwota",
          "Number of settled transactions (bar length) · amount",
        )}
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
          <div key={d.name} className="dash-group">
            <p className="dash-group-title">{d.name}</p>
            {CATEGORIES.map((c) => {
              const row = d.rows.find((r) => r.category === c.id);
              const count = row?.txCount ?? 0;
              const key = `${d.name}-${c.id}`;
              const label = `${d.name}, ${c.label()}: ${count} ${t("transakcji", "transactions")}, ${formatPln(row?.totalGrosze ?? 0)}`;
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
                  <span className="dash-bar-label">{c.label()}</span>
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
