// SimulatedPhone: izolowany kontekst mobilny Playwright (własny IndexedDB, localStorage, Service Worker,
// przełącznik trybu offline / trybu samolotowego, obsługa wymiany kodów QR oraz zbieranie błędów konsoli).
import type { Browser, BrowserContext, Page } from "playwright-core";
import { expect } from "vitest";
import type { DemoProfileId } from "@mtarcza/core";

export type AppRole = "client" | "terminal" | "dashboard";

const ROLE_PATH: Record<AppRole, string> = {
  client: "/",
  terminal: "/terminal",
  dashboard: "/dashboard",
};

export interface DisplayedQr {
  text: string;
  statsText: string;
  overBudget: boolean;
  canvasWidth: number;
  canvasHeight: number;
}

export class SimulatedPhone {
  readonly name: string;
  readonly context: BrowserContext;
  readonly page: Page;
  readonly pageErrors: string[] = [];
  readonly consoleErrors: string[] = [];
  private readonly expectedConsolePatterns: RegExp[] = [];
  private readonly baseUrl: string;
  private isOffline = false;

  private constructor(name: string, baseUrl: string, context: BrowserContext, page: Page) {
    this.name = name;
    this.baseUrl = baseUrl;
    this.context = context;
    this.page = page;

    page.on("pageerror", (err) => {
      this.pageErrors.push(err.message);
    });
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const text = msg.text();
        // Ignorujemy oczekiwane błędy sieciowe w trybie samolotowym oraz oczekiwane 409 Conflict / kamerę headless
        if (
          this.isOffline &&
          (text.includes("ERR_INTERNET_DISCONNECTED") || text.includes("Failed to fetch") || text.includes("net::"))
        ) {
          return;
        }
        if (text.includes("status of 409") || text.includes("NotAllowedError") || text.includes("NotFoundError")) {
          return;
        }
        if (this.expectedConsolePatterns.some((re) => re.test(text))) {
          return;
        }
        this.consoleErrors.push(text);
      }
    });

    // Automatyczne potwierdzanie okien window.confirm (np. Anuluj transakcję / Reset punktu)
    page.on("dialog", async (dialog) => {
      await dialog.accept();
    });
  }

  static async create(
    browser: Browser,
    baseUrl: string,
    name: string,
    opts: { desktop?: boolean } = {},
  ): Promise<SimulatedPhone> {
    const context = await browser.newContext({
      viewport: opts.desktop ? { width: 1280, height: 900 } : { width: 390, height: 844 },
      isMobile: !opts.desktop,
      hasTouch: !opts.desktop,
      locale: "pl-PL",
      serviceWorkers: "allow",
    });
    const page = await context.newPage();
    return new SimulatedPhone(name, baseUrl, context, page);
  }

  async close(): Promise<void> {
    await this.context.close();
  }

  async openRole(role: AppRole, opts?: { demo?: boolean }): Promise<void> {
    const query = opts?.demo === true ? "?demo=1" : opts?.demo === false ? "?demo=0" : "";
    await this.page.goto(`${this.baseUrl}${ROLE_PATH[role]}${query}`, { waitUntil: "domcontentloaded" });
    await this.page.locator("header.topbar").waitFor({ state: "visible", timeout: 15_000 });
  }

  /** Czeka na aktywację Service Workera (wymagane przed pierwszym offline reload). */
  async waitForServiceWorkerReady(): Promise<void> {
    await this.page.evaluate(async () => {
      if (!("serviceWorker" in navigator)) return;
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise<void>((resolve) => {
          const onChange = () => {
            navigator.serviceWorker.removeEventListener("controllerchange", onChange);
            resolve();
          };
          navigator.serviceWorker.addEventListener("controllerchange", onChange);
          window.setTimeout(resolve, 4000);
        });
      }
    });
  }

  /** Przełącza tryb samolotowy (prawdziwy offline na poziomie przeglądarki + zdarzenie window offline/online). */
  async setOffline(offline: boolean): Promise<void> {
    this.isOffline = offline;
    await this.context.setOffline(offline);
    await this.page.evaluate((off) => {
      window.dispatchEvent(new Event(off ? "offline" : "online"));
    }, offline);
  }

  /** Odświeża stronę i zwraca zmierzony czas DOMContentLoaded (ms). */
  async reloadAndMeasureMs(): Promise<number> {
    const start = performance.now();
    await this.page.reload({ waitUntil: "domcontentloaded" });
    await this.page.locator("header.topbar").waitFor({ state: "visible", timeout: 15_000 });
    return Math.round(performance.now() - start);
  }

  // -------------------------------------------------------------------------
  // Akcje klienta
  // -------------------------------------------------------------------------

  async openDemoPanel(): Promise<void> {
    const details = this.page.locator("details.demo-panel");
    await details.waitFor({ state: "visible" });
    const isOpen = await details.evaluate((el) => (el as HTMLDetailsElement).open);
    if (!isOpen) {
      await details.locator("summary").click();
    }
  }

  async selectClientProfile(profileId: DemoProfileId): Promise<void> {
    // Ekran klienta renderuje się po wczytaniu portfela z IndexedDB: czekamy na którykolwiek wybór profilu,
    // zanim sprawdzimy, czy to tryb demo (inaczej wyścig: panel demo jeszcze nie istnieje).
    await this.page
      .locator("details.demo-panel, section.card select")
      .first()
      .waitFor({ state: "visible", timeout: 10_000 });
    const demoDetails = this.page.locator("details.demo-panel");
    if ((await demoDetails.count()) > 0) {
      await this.openDemoPanel();
      await demoDetails.locator("select").selectOption(profileId);
    } else {
      const normalSelect = this.page.locator("section.card select");
      await normalSelect.waitFor({ state: "visible", timeout: 10_000 });
      await normalSelect.selectOption(profileId);
    }
    // Czekamy aż stan portfela przeładuje się z IndexedDB
    await this.page
      .locator("p:has-text('Ładowanie portfela')")
      .waitFor({ state: "hidden", timeout: 10_000 })
      .catch(() => {});
  }

  async issueClientCertificateOnline(): Promise<void> {
    const primaryIssueBtn = this.page.locator("button:has-text('Pobierz certyfikat (online)')");
    if (await primaryIssueBtn.isVisible().catch(() => false)) {
      await primaryIssueBtn.click();
    } else {
      await this.openDemoPanel();
      await this.page.locator("details.demo-panel button:has-text('certyfikat')").first().click();
    }
    await this.page.locator("section.wallet-card").waitFor({ state: "visible", timeout: 10_000 });
  }

  async takeClientSnapshot(): Promise<void> {
    await this.openDemoPanel();
    await this.page.locator("button:has-text('Zapisz stan (snapshot)')").click();
    await this.page.locator("text=Snapshot z").waitFor({ state: "visible", timeout: 5_000 });
  }

  async simulateClientRollback(): Promise<void> {
    await this.openDemoPanel();
    await this.page.locator("button:has-text('Symuluj Rollback')").click();
    await this.page.waitForTimeout(150);
  }

  // -------------------------------------------------------------------------
  // Akcje terminala
  // -------------------------------------------------------------------------

  async selectMerchant(merchantId: number): Promise<void> {
    await this.page.locator("section.terminal-head select").selectOption(String(merchantId));
    await this.page.locator(`text=ID ${merchantId} ·`).waitFor({ state: "visible", timeout: 10_000 });
    await this.page
      .locator("input.activation-input, input.amount-input, button:has-text('e-Recepta (0 PLN)')")
      .first()
      .waitFor({
        state: "visible",
        timeout: 10_000,
      });
  }

  /** Logowanie sztabu na /dashboard i oczekiwanie na sekcję Terminale. */
  async loginStaff(token = "sztab-demo"): Promise<void> {
    const tokenInput = this.page.locator("#staff-token");
    if (await tokenInput.isVisible().catch(() => false)) {
      await tokenInput.fill(token);
      await this.page.locator("form.dash-login button[type='submit']").click();
    }
    await this.page.locator("section[aria-label='Terminale']").waitFor({ state: "visible", timeout: 10_000 });
  }

  /** Wydaje kod aktywacyjny dla wybranego punktu z panelu Sztabu (/dashboard). */
  async issueActivationCodeFromDashboard(merchantId: number): Promise<string> {
    const row = this.page.locator(`section[aria-label='Terminale'] tr[data-merchant-id='${merchantId}']`);
    await row.waitFor({ state: "visible", timeout: 10_000 });
    await row.locator("button").click();
    const codeEl = row.locator("span.dash-code");
    await codeEl.waitFor({ state: "visible", timeout: 10_000 });
    return ((await codeEl.textContent()) ?? "").trim();
  }

  /** Aktywuje punkt na /terminal za pomocą kodu ze sztabu. */
  async activateTerminal(merchantId: number, activationCode: string): Promise<void> {
    await this.selectMerchant(merchantId);
    const input = this.page.locator("input.activation-input");
    await input.waitFor({ state: "visible", timeout: 10_000 });
    await input.fill(activationCode);
    await this.page.locator("button:has-text('Aktywuj terminal')").click();
    await input.waitFor({ state: "hidden", timeout: 10_000 });
    await this.page.locator("input.amount-input, button:has-text('e-Recepta (0 PLN)')").first().waitFor({
      state: "visible",
      timeout: 10_000,
    });
  }

  async createTerminalSaleQr(amountPln: string, categoryLabel?: "Woda" | "Żywność" | "Leki"): Promise<DisplayedQr> {
    const amountInput = this.page.locator("input.amount-input");
    await amountInput.waitFor({ state: "visible" });
    await amountInput.fill(amountPln);
    if (categoryLabel) {
      await this.page.locator(`div[aria-label='Kategoria'] button:has-text('${categoryLabel}')`).click();
    }
    await this.page.locator("button.btn-primary.btn-xl").click();
    return this.readDisplayedQr();
  }

  async createTerminalRxQr(): Promise<DisplayedQr> {
    await this.page.locator("button:has-text('e-Recepta (0 PLN)')").click();
    await this.page.locator("button:has-text('Wystaw kod e-Recepty')").click();
    return this.readDisplayedQr();
  }

  // -------------------------------------------------------------------------
  // Odczyt i wstrzykiwanie kodów QR (canvas + fallback)
  // -------------------------------------------------------------------------

  async readDisplayedQr(): Promise<DisplayedQr> {
    const fallback = this.page.locator("#qr-text-fallback");
    await fallback.waitFor({ state: "attached", timeout: 10_000 });
    const text = await fallback.inputValue();
    const statsEl = this.page.locator(".qr-stats");
    const statsText = (await statsEl.textContent()) ?? "";
    const overBudget = await statsEl.evaluate((el) => el.classList.contains("text-danger"));

    // Czekamy aż QRCode.toCanvas faktycznie narysuje kod na <canvas>
    await this.page.waitForFunction(() => {
      const c = document.querySelector(".qr-frame canvas") as HTMLCanvasElement | null;
      return c !== null && c.width > 50 && c.height > 50;
    });
    const dims = await this.page.locator(".qr-frame canvas").evaluate((c) => {
      const canvas = c as HTMLCanvasElement;
      return { width: canvas.width, height: canvas.height };
    });

    expect(text.startsWith("MT1:"), `[${this.name}] QR tekst nie ma prefiksu MT1:`).toBe(true);
    return {
      text,
      statsText,
      overBudget,
      canvasWidth: dims.width,
      canvasHeight: dims.height,
    };
  }

  async scanQrText(qrText: string): Promise<void> {
    const details = this.page.locator(".qr-scanner details.qr-fallback");
    await details.waitFor({ state: "visible", timeout: 10_000 });
    const isOpen = await details.evaluate((el) => (el as HTMLDetailsElement).open);
    if (!isOpen) {
      await details.locator("summary").click();
    }
    await details.locator("textarea").fill(qrText);
    await details.locator("button:has-text('Użyj wklejonego kodu')").click();
  }

  /** Pełna strona klienta: przycisk Zapłać -> skan QR #1 -> weryfikacja potwierdzenia -> podpis -> QR #2. */
  async clientPayForQr1(
    qr1Text: string,
    expected?: { merchantName?: string; amountContains?: string },
  ): Promise<DisplayedQr> {
    await this.page.locator("button.btn-pay").click();
    await this.scanQrText(qr1Text);

    await this.page.locator(".confirm-card").waitFor({ state: "visible", timeout: 10_000 });
    if (expected?.merchantName) {
      await expect(this.page.locator(".confirm-merchant").textContent()).resolves.toContain(expected.merchantName);
    }
    if (expected?.amountContains) {
      await expect(this.page.locator(".confirm-amount").textContent()).resolves.toContain(expected.amountContains);
    }

    await this.page.locator(".confirm button.btn-primary.btn-xl").click();
    return this.readDisplayedQr();
  }

  async clientFinishQrView(): Promise<void> {
    await this.page.locator("button:has-text('Gotowe')").click();
    await this.page.locator("button.btn-pay").waitFor({ state: "visible", timeout: 10_000 });
  }

  /** Pełna strona terminala: Skanuj kod klienta -> wstrzyknięcie QR #2 -> odczyt StatusScreen. */
  async terminalAcceptQr2(qr2Text: string): Promise<{
    kind: "success" | "error";
    title: string;
    fullText: string;
  }> {
    await this.page.locator("button:has-text('Skanuj kod klienta')").click();
    await this.scanQrText(qr2Text);

    const status = this.page.locator("section.status-screen");
    await status.waitFor({ state: "visible", timeout: 10_000 });
    const isSuccess = await status.evaluate((el) => el.classList.contains("status-success"));
    const title = ((await status.locator(".status-title").textContent()) ?? "").trim();
    const fullText = ((await status.textContent()) ?? "").trim();
    return { kind: isSuccess ? "success" : "error", title, fullText };
  }

  async terminalNextCustomer(): Promise<void> {
    await this.page.locator("button.btn-status").click();
    await this.page.locator("section.terminal-head").waitFor({ state: "visible", timeout: 10_000 });
  }

  async visibleText(): Promise<string> {
    return (await this.page.locator("body").innerText()).trim();
  }

  allowExpectedConsoleError(pattern: RegExp): void {
    this.expectedConsolePatterns.push(pattern);
  }

  assertCleanRuntime(): void {
    expect(this.pageErrors, `[${this.name}] nieobsłużone błędy JS (pageerror): ${this.pageErrors.join(" | ")}`).toEqual(
      [],
    );
    expect(this.consoleErrors, `[${this.name}] nieoczekiwane błędy konsoli: ${this.consoleErrors.join(" | ")}`).toEqual(
      [],
    );
  }
}
