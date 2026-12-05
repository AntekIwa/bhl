import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { describeError } from "./format";

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

/** Stan sieci przeglądarki (navigator.onLine). */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

/** Wartość w localStorage (wybór profilu / punktu przeżywa odświeżenie strony offline). */
export function useLocalStorage<T extends string | number>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    const raw = localStorage.getItem(key);
    if (raw === null) return initial;
    return (typeof initial === "number" ? Number(raw) : raw) as T;
  });
  useEffect(() => {
    localStorage.setItem(key, String(value));
  }, [key, value]);
  return [value, setValue];
}

/** Uruchamia akcję asynchroniczną z blokadą podwójnego kliknięcia i czytelnym błędem. */
export function useAction(): {
  busy: boolean;
  error: string | null;
  clearError: () => void;
  run: <T>(fn: () => Promise<T>) => Promise<T | undefined>;
} {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async <T,>(fn: () => Promise<T>) => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (err) {
      console.error(err);
      setError(describeError(err));
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, clearError: () => setError(null), run };
}

export const nowSec = () => Math.floor(Date.now() / 1000);
