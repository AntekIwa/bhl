import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ErrorCode, QR_FRAME_MAX_RAW_BYTES } from "@mtarcza/core";
import { NetworkBadge } from "../src/components/NetworkBadge";
import { QrDisplay } from "../src/components/QrDisplay";
import { StatusScreen } from "../src/components/StatusScreen";
import { ERROR_MESSAGES } from "../src/lib/format";

describe("Komponenty UI (SSR smoke tests)", () => {
  it("StatusScreen renderuje widok sukcesu oraz błędu z czytelnym kodem protokołu", () => {
    const successHtml = renderToStaticMarkup(
      <StatusScreen kind="success" title="Zapłacono 45,00 PLN" actionLabel="Gotowe" onAction={vi.fn()}>
        <p>Sklep Spożywczy Kłos</p>
      </StatusScreen>,
    );
    expect(successHtml).toContain("status-success");
    expect(successHtml).toContain("Zapłacono 45,00 PLN");
    expect(successHtml).toContain("Sklep Spożywczy Kłos");
    expect(successHtml).toContain("Gotowe");

    const errorHtml = renderToStaticMarkup(
      <StatusScreen
        kind="error"
        code={ErrorCode.FORK_DETECTED}
        detail="tx_seq=1"
        actionLabel="Zamknij"
        onAction={vi.fn()}
      />,
    );
    expect(errorHtml).toContain("status-error");
    expect(errorHtml).toContain(ERROR_MESSAGES[ErrorCode.FORK_DETECTED].title);
    expect(errorHtml).toContain(ErrorCode.FORK_DETECTED);
    expect(errorHtml).toContain("tx_seq=1");
  });

  it("QrDisplay pokazuje rozmiar ramki, liczbę wpisów Gossip i ostrzeżenie powyżej limitu", () => {
    const okHtml = renderToStaticMarkup(
      <QrDisplay text="MT1:abc" frameRawBytes={420} gossipRecordCount={8} caption="Pokaż kasjerowi" />,
    );
    expect(okHtml).toContain("Pokaż kasjerowi");
    expect(okHtml).toContain("QrFrame: 420 B");
    expect(okHtml).toContain("Gossip: 8 wpisów");
    expect(okHtml).not.toContain("ponad budżet");

    const overHtml = renderToStaticMarkup(
      <QrDisplay text="MT1:xyz" frameRawBytes={QR_FRAME_MAX_RAW_BYTES + 10} />,
    );
    expect(overHtml).toContain(`ponad budżet ${QR_FRAME_MAX_RAW_BYTES} B!`);
  });

  it("NetworkBadge renderuje stan ONLINE z atrybutem aria-live", () => {
    const html = renderToStaticMarkup(<NetworkBadge />);
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain(">Online<");
  });
});
