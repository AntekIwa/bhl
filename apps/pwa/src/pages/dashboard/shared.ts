// Panel Sztabu Kryzysowego — Wspólne elementy panelu sztabu: cache telemetrii, token sesji, zapytania z tokenem, formatowanie.
import { ProductCategory } from "@mtarcza/core";
import type { TelemetryDashboardResponse } from "@mtarcza/core";
import { STAFF_TOKEN_KEY } from "../../lib/roles";
import { getLang, t } from "../../lib/i18n";

export const CACHE_KEY = "mtarcza.dashboard.lastTelemetry";
export const REFRESH_MS = 5000;

/** Kolejność i kolory kategorii są stałe (kolor = kategoria, nigdy ranga). Paleta zwalidowana na #000. */
export const CATEGORIES: Array<{ id: number; label: () => string; slot: number }> = [
  { id: ProductCategory.CATEGORY_WATER, label: () => t("Woda", "Water"), slot: 1 },
  { id: ProductCategory.CATEGORY_FOOD, label: () => t("Żywność", "Food"), slot: 2 },
  { id: ProductCategory.CATEGORY_MEDICINE, label: () => t("Leki", "Medicine"), slot: 3 },
  { id: ProductCategory.CATEGORY_PRESCRIPTION, label: () => t("e-Recepty", "e-Prescriptions"), slot: 4 },
];

export const pln = {
  pl: new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  en: new Intl.NumberFormat("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
};
export const formatPln = (grosze: number) => `${pln[getLang()].format(grosze / 100)} PLN`;

export interface Cached {
  data: TelemetryDashboardResponse;
  fetchedAtMs: number;
}

export function readCache(): Cached | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as Cached) : null;
  } catch {
    return null;
  }
}

/** Token sztabu tylko na czas sesji karty (rzutnik / laptop sztabu); zamknięcie karty = wylogowanie. */
export const TOKEN_KEY = STAFF_TOKEN_KEY;

export function readToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export class UnauthorizedError extends Error {}

export async function staffFetch<T>(
  token: string,
  path: string,
  method: "GET" | "POST" = "GET",
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = { authorization: `Bearer ${token}` };
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(path, {
    method,
    cache: "no-store",
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) throw new UnauthorizedError();
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

export const fetchTelemetry = (token: string) =>
  staffFetch<TelemetryDashboardResponse>(token, "/api/dashboard/telemetry");
