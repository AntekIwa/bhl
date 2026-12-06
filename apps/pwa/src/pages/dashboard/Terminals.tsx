// Panel Sztabu Kryzysowego — Aktywacja terminali kodami jednorazowymi.
import { useCallback, useEffect, useState } from "react";
import type {
  ActivationCodeResponse,
  AdminMerchantsResponse,
  AdminMerchantStatus,
  BatchActivationCodesResponse,
} from "@mtarcza/core";
import { locale, t } from "../../lib/i18n";
import { REFRESH_MS, UnauthorizedError, staffFetch } from "./shared";

const timeFmt = (sec: number) =>
  new Date(sec * 1000).toLocaleString(locale(), {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

/** Aktywacja terminali: sztab wydaje jednorazowy kod, kasjer wpisuje go w widoku Terminala. */
export function Terminals({
  token,
  onUnauthorized,
}: {
  token: string;
  onUnauthorized: (notice?: string | null) => void;
}) {
  const [merchants, setMerchants] = useState<AdminMerchantStatus[] | null>(null);
  const [codes, setCodes] = useState<Record<number, ActivationCodeResponse>>({});
  const [error, setError] = useState<string | null>(null);

  const handle = useCallback(
    (err: unknown) => {
      if (err instanceof UnauthorizedError)
        onUnauthorized(t("Sesja wygasła — zaloguj się ponownie", "Session expired — sign in again"));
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
        t(
          `Punkt „${m.name}” ma aktywny terminal. Nowa aktywacja odetnie obecny telefon (jego niezsynchronizowane paragony nie zostaną rozliczone). Kontynuować?`,
          `“${m.name}” has an active terminal. A new activation will cut off the current phone (its unsynced receipts will not be settled). Continue?`,
        ),
      )
    ) {
      return;
    }
    try {
      const code = await staffFetch<ActivationCodeResponse>(
        token,
        `/api/admin/merchants/${m.merchantId}/activation-code`,
        "POST",
      );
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
          <button type="button" className="dash-btn dash-btn-small" onClick={() => void issueBatchCodes()}>
            {t("Wygeneruj kody dla wszystkich nieaktywnych", "Generate codes for all inactive")}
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
                    {codeValid ? (
                      <span className="dash-code" aria-label={`${t("Kod aktywacyjny", "Activation code")} ${m.name}`}>
                        {code.activationCode}
                      </span>
                    ) : m.activationCodeExpiresAtSec !== null ? (
                      <span className="dash-muted dash-small">
                        {t("kod wydany, ważny do", "code issued, valid until")}{" "}
                        {timeFmt(m.activationCodeExpiresAtSec)}{" "}
                      </span>
                    ) : null}{" "}
                    <button type="button" className="dash-btn dash-btn-small" onClick={() => void issueCode(m)}>
                      {m.enrolledAtSec !== null
                        ? t("Nowy kod (zmiana telefonu)", "New code (phone change)")
                        : t("Wygeneruj kod", "Generate code")}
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
