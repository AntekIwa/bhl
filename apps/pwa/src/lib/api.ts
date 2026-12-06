// Klient HTTP Centrali (działa tylko online: przed blackoutem i po powrocie sieci).
// Ścieżki względne: Vite proxy /api -> http://localhost:3001 (dev i preview).
import { getLang, t } from "./i18n";
import {
  ErrorCode,
  type EnrollMerchantRequest,
  type EnrollMerchantResponse,
  type IssueCertRequest,
  type IssueCertResponse,
  type MerchantDirectoryResponse,
  type RevokeCertRequest,
  type RevokeCertResponse,
  type SyncResponse,
} from "@mtarcza/core";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: ErrorCode,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Komunikaty Centrali bez ErrorCode protokołu (te tłumaczy format.ts) — po angielsku. */
const SERVER_MESSAGES_EN: Record<string, string> = {
  INVALID_ACTIVATION_CODE: "Invalid, used or expired activation code",
  CITIZEN_UNKNOWN: "Unknown citizen",
  BAD_REQUEST: "Invalid request",
  INVALID_PUBKEY: "Invalid device key",
};

async function request<T>(path: string, init: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new ApiError(
      t("Brak połączenia z Centralą (tryb offline?)", "No connection to the central server (offline?)"),
      0,
    );
  }
  if (!res.ok) {
    let code: ErrorCode | undefined;
    let message = t(
      `Centrala odpowiedziała błędem HTTP ${res.status}`,
      `The central server returned HTTP error ${res.status}`,
    );
    try {
      const body = (await res.json()) as { error?: string; code?: string; message?: string };
      const raw = body.code ?? body.error;
      if (raw && raw in ErrorCode) code = raw as ErrorCode;
      if (body.message) message = body.message;
      if (getLang() === "en" && raw && raw in SERVER_MESSAGES_EN) message = SERVER_MESSAGES_EN[raw]!;
    } catch {
      /* body nie jest JSON-em */
    }
    if (res.status === 409) code ??= ErrorCode.ACTIVE_LEASE_CONFLICT;
    throw new ApiError(message, res.status, code);
  }
  return (await res.json()) as T;
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

export function issueCertificate(req: IssueCertRequest): Promise<IssueCertResponse> {
  return request("/api/certificates/issue", json(req));
}

export function revokeCertificate(req: RevokeCertRequest): Promise<RevokeCertResponse> {
  return request("/api/certificates/revoke", json(req));
}

/** Body: binarny SignedEnvelope(PAYLOAD_SYNC_UPLOAD) z buildSyncUpload. */
export function postSync(body: Uint8Array): Promise<SyncResponse> {
  return request("/api/sync", {
    method: "POST",
    headers: { "content-type": "application/octet-stream" },
    body: new Uint8Array(body),
  });
}

/** Katalog kluczy aktywowanych terminali (cache'owany w IndexedDB na czas blackoutu). */
export function fetchMerchantDirectory(): Promise<MerchantDirectoryResponse> {
  return request("/api/merchants/directory", { cache: "no-store" });
}

/** Aktywacja terminala jednorazowym kodem ze sztabu. */
export function enrollMerchant(req: EnrollMerchantRequest): Promise<EnrollMerchantResponse> {
  return request("/api/merchants/enroll", json(req));
}
