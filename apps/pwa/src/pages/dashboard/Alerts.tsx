// Panel Sztabu Kryzysowego — Zwijana lista alertów: podwójne wydania i klony e-Recept.
import { useMemo, useState } from "react";
import type { TelemetryDashboardResponse } from "@mtarcza/core";
import { t } from "../../lib/i18n";
import { formatPln } from "./shared";

export function Alerts({ data }: { data: TelemetryDashboardResponse }) {
  // Jedna karta na portfel: jeden oszust = jeden incydent z listą wszystkich prób.
  const byWallet = useMemo(() => {
    const groups = new Map<string, TelemetryDashboardResponse["detectedForks"]>();
    for (const f of data.detectedForks) groups.set(f.walletId, [...(groups.get(f.walletId) ?? []), f]);
    return [...groups.values()];
  }, [data.detectedForks]);
  // Stan w komponencie, nie w atrybucie: odświeżanie telemetrii nie rozwija listy zwiniętej przez sztab.
  const [open, setOpen] = useState(true);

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
      <details className="dash-collapse" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary className="dash-collapse-summary">
          <h2>{t("Alerty", "Alerts")}</h2>
          <span className="dash-collapse-count">
            <span className="dash-status">⛔ {byWallet.length + data.rxClones.length}</span>
            {t("podwójne wydania", "double spending")}: {byWallet.length} ·{" "}
            {t("klony e-Recept", "cloned e-Prescriptions")}: {data.rxClones.length}
          </span>
          <span className="dash-collapse-hint">{open ? t("Zwiń", "Collapse") : t("Rozwiń", "Expand")}</span>
        </summary>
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
                  {t("Konto do windykacji", "Account for recovery")}:{" "}
                  <strong className="dash-mono">{first.bankAccountId}</strong> · {t("portfel", "wallet")}{" "}
                  <span className="dash-mono">{first.walletId.slice(0, 16)}…</span>
                </p>
                <ul className="dash-attempts">
                  {forks.map((f) => (
                    <li key={f.id}>
                      tx_seq {f.conflictingSeq}: {t("najpierw", "first at")} <strong>{f.merchantA}</strong>,{" "}
                      {t("potem ponownie w", "then again at")} <strong>{f.merchantB}</strong> ·{" "}
                      {formatPln(f.amountGrosze)}
                      <details>
                        <summary>
                          {t(
                            "Dowód: 2 paragony podpisane kluczem urządzenia",
                            "Evidence: 2 receipts signed with the device key",
                          )}
                        </summary>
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
      </details>
    </section>
  );
}
