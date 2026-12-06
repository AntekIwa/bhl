// Skaner kodów QR (html5-qrcode) z fallbackiem wklejania tekstu `MT1:...`.
//
// Strażniki:
// - React <StrictMode> montuje efekt dwa razy: stop() wolno wołać dopiero po zakończeniu start(),
//   więc cleanup czeka na startPromise i sprawdza scanner.isScanning.
// - Kamera jest zamykana natychmiast po pierwszym poprawnym odczycie (oszczędzanie baterii).
// - Kody bez prefiksu QR_PREFIX są ignorowane (skaner czyta dalej).
import { useEffect, useId, useRef, useState } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import { QR_PREFIX } from "@mtarcza/core";
import { useWakeLock } from "../lib/hooks";
import { t } from "../lib/i18n";

// html5-qrcode wywołuje video.play() bez obsługi odrzucenia. Gdy klient wyjdzie ze skanera, zanim kamera
// ruszy („Wróć”, anulowanie), przeglądarka przerywa play() — to nieszkodliwe, ale wyglądało jak nieobsłużony błąd.
if (typeof window !== "undefined") {
  window.addEventListener("unhandledrejection", (e) => {
    const r: unknown = e.reason;
    if (r instanceof DOMException && r.name === "AbortError" && /play\(\) request was interrupted/.test(r.message)) {
      e.preventDefault();
    }
  });
}

/** Ostatnie zatrzymanie kamery: nowy start czeka, aż poprzednia instancja zwolni kamerę (StrictMode / remount). */
let lastStop: Promise<void> = Promise.resolve();

export interface QrScannerProps {
  /** Wywoływane dokładnie raz, z tekstem zaczynającym się od `MT1:`. */
  onScan: (text: string) => void;
  /** Podpowiedź nad podglądem kamery. */
  hint?: string;
}

export function QrScanner({ onScan, hint }: QrScannerProps) {
  const elementId = `qr-reader-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;
  const deliveredRef = useRef(false);
  const stopRef = useRef<() => Promise<void>>(() => Promise.resolve());
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [pasted, setPasted] = useState("");
  // Celowanie kamerą trwa: ekran nie gaśnie w trakcie skanowania.
  useWakeLock(true);

  function deliver(text: string) {
    if (deliveredRef.current) return;
    deliveredRef.current = true;
    onScanRef.current(text);
  }

  useEffect(() => {
    let isMounted = true;
    let stopPromise: Promise<void> | null = null;
    const scanner = new Html5Qrcode(elementId, {
      verbose: false,
      formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
      useBarCodeDetectorIfSupported: true,
    });

    // Idempotentne: każde wywołanie zwraca tę samą obietnicę faktycznego zamknięcia kamery.
    const stopSafely = (): Promise<void> => {
      stopPromise ??= startPromise.then(async () => {
        try {
          if (scanner.isScanning) await scanner.stop();
          scanner.clear();
        } catch {
          /* kamera już zamknięta */
        }
      });
      return stopPromise;
    };
    stopRef.current = stopSafely;

    const onDecoded = (decodedText: string) => {
      if (!isMounted || stopPromise || !decodedText.startsWith(QR_PREFIX)) return;
      void stopSafely().then(() => {
        if (isMounted) deliver(decodedText);
      });
    };

    const startPromise: Promise<unknown> = lastStop
      .then(() => {
        if (!isMounted) return null;
        return scanner.start(
          { facingMode: "environment" },
          {
            fps: 12,
            // Duże, gęste kody (~880 znaków): skanujemy prawie cały kadr (html5-qrcode wymaga >= 50 px).
            qrbox: (w, h) => {
              const side = Math.max(50, Math.floor(Math.min(w, h) * 0.9));
              return { width: side, height: side };
            },
          },
          onDecoded,
          undefined,
        );
      })
      .catch((err: unknown) => {
        if (isMounted) {
          setCameraError(
            err instanceof Error
              ? err.message
              : typeof err === "string"
                ? err
                : t("Brak dostępu do kamery", "No camera access"),
          );
        }
      });

    return () => {
      isMounted = false;
      lastStop = stopSafely();
    };
  }, [elementId]);

  function submitPasted() {
    const text = pasted.trim();
    if (!text.startsWith(QR_PREFIX)) return;
    // Zatrzymujemy kamerę zanim React odmontuje <video> (chroni przed przerwaniem video.play()).
    void stopRef.current().then(() => deliver(text));
  }

  const pastedValid = pasted.trim().startsWith(QR_PREFIX);

  return (
    <div className="qr-scanner">
      {hint && <p className="qr-caption">{hint}</p>}
      <div id={elementId} className="qr-reader" />
      {cameraError && (
        <p className="text-warning">
          {t("Kamera niedostępna", "Camera unavailable")} ({cameraError}).{" "}
          {t(
            "Na telefonie wymagane jest HTTPS. Możesz wkleić kod poniżej.",
            "Phones require HTTPS. You can paste the code below.",
          )}
        </p>
      )}
      <details className="qr-fallback" open={cameraError !== null}>
        <summary>{t("Wklej kod jako tekst", "Paste the code as text")}</summary>
        <textarea rows={4} placeholder={`${QR_PREFIX}...`} value={pasted} onChange={(e) => setPasted(e.target.value)} />
        <button type="button" className="btn btn-secondary" disabled={!pastedValid} onClick={submitPasted}>
          {t("Użyj wklejonego kodu", "Use pasted code")}
        </button>
      </details>
    </div>
  );
}
