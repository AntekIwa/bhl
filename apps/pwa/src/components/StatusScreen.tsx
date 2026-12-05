// Pełnoekranowy wynik transakcji: zielony (akceptacja) lub czerwony (odrzucenie z kodem protokołu).
import type { ReactNode } from "react";
import type { ErrorCode } from "@mtarcza/core";
import { ERROR_MESSAGES } from "../lib/format";

export type StatusScreenProps =
  | { kind: "success"; title: string; children?: ReactNode; actionLabel: string; onAction: () => void }
  | { kind: "error"; code: ErrorCode; detail?: string; children?: ReactNode; actionLabel: string; onAction: () => void };

export function StatusScreen(props: StatusScreenProps) {
  const isError = props.kind === "error";
  const message = isError ? ERROR_MESSAGES[props.code] : null;
  return (
    <section className={`status-screen ${isError ? "status-error" : "status-success"}`} role="alert">
      <div className="status-icon" aria-hidden="true">
        {isError ? "✕" : "✓"}
      </div>
      <h2 className="status-title">{isError ? message!.title : props.title}</h2>
      {isError && (
        <>
          <p className="status-hint">{message!.hint}</p>
          <p className="status-code">
            Kod: <strong>{props.code}</strong>
            {props.detail && <> — {props.detail}</>}
          </p>
        </>
      )}
      {props.children}
      <button type="button" className="btn btn-status" onClick={props.onAction} autoFocus>
        {props.actionLabel}
      </button>
    </section>
  );
}
