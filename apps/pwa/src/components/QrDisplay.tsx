// Wyświetlanie ramki QrFrame jako kodu QR (poziom korekcji L) + rozmiar ramki + fallback tekstowy.
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { QR_FRAME_MAX_RAW_BYTES } from "@mtarcza/core";
import { useWakeLock } from "../lib/hooks";
import { plural, t } from "../lib/i18n";

export interface QrDisplayProps {
  /** Pełny tekst `MT1:...`. */
  text: string;
  /** Surowy rozmiar ramki QrFrame w bajtach (przed Base64url). */
  frameRawBytes: number;
  /** Liczba wpisów w dołączonej paczce Gossip (opcjonalnie). */
  gossipRecordCount?: number;
  /** Podpis nad kodem, np. „Pokaż kasjerowi”. */
  caption?: string;
}

export function QrDisplay({ text, frameRawBytes, gossipRecordCount, caption }: QrDisplayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(() => (typeof window === "undefined" ? 390 : window.innerWidth));
  // Kod musi być widoczny, aż druga strona go zeskanuje — ekran nie gaśnie.
  useWakeLock(true);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    // Szerokość dopasowana do ekranu telefonu; QR zawsze czarny na białym (kamery nie czytają odwróconych kodów).
    const width = Math.max(200, Math.min(viewportWidth - 88, 340));
    QRCode.toCanvas(canvas, text, {
      errorCorrectionLevel: "L",
      margin: 4,
      width,
      color: { dark: "#000000", light: "#ffffff" },
    })
      .then(() => {
        if (!cancelled) setRenderError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setRenderError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [text, viewportWidth]);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    },
    [],
  );

  async function copy() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      // Fallback bez Clipboard API (np. HTTP na telefonie): zaznacz tekst do ręcznego skopiowania.
      const area = textareaRef.current;
      if (area) {
        area.select();
        ok = document.execCommand("copy");
      }
    }
    if (!ok) return;
    setCopied(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 1500);
  }

  const overBudget = frameRawBytes > QR_FRAME_MAX_RAW_BYTES;

  return (
    <div className="qr-display">
      {caption && <p className="qr-caption">{caption}</p>}
      <div className="qr-frame">
        <canvas ref={canvasRef} aria-label={t("Kod QR transakcji", "Transaction QR code")} role="img" />
      </div>
      {renderError && (
        <p className="text-danger">
          {t("Nie udało się narysować kodu", "Could not draw the code")}: {renderError}
        </p>
      )}
      <p className={`qr-stats ${overBudget ? "text-danger" : ""}`}>
        QrFrame: {frameRawBytes} B
        {gossipRecordCount !== undefined && (
          <>
            {" "}
            | Gossip: {gossipRecordCount} {plural(gossipRecordCount, "wpis", "wpisy", "wpisów", "entry", "entries")}
          </>
        )}
        {overBudget && <> ({t("ponad budżet", "over budget")} {QR_FRAME_MAX_RAW_BYTES} B!)</>}
      </p>
      <details className="qr-fallback">
        <summary>
          {t("Brak kamery? Skopiuj kod jako tekst", "No camera? Copy the code as text")} ({text.length}{" "}
          {plural(text.length, "znak", "znaki", "znaków", "character", "characters")})
        </summary>
        <textarea ref={textareaRef} id="qr-text-fallback" readOnly value={text} rows={4} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="btn btn-secondary" onClick={copy}>
          {copied ? t("Skopiowano ✓", "Copied ✓") : t("Kopiuj tekst kodu", "Copy code text")}
        </button>
      </details>
    </div>
  );
}
