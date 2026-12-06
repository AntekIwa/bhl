// E2E Suite 5: Geometria układu desktop + mobile (zero skoku paska nawigacji na Sztabie i zero poziomego przepełnienia).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Page } from "playwright-core";
import { SimulatedPhone } from "./helpers/phone.js";
import { startE2eRuntime, type E2eRuntime } from "./helpers/runtime.js";

let runtime: E2eRuntime;

beforeAll(async () => {
  runtime = await startE2eRuntime();
});

afterAll(async () => {
  await runtime.close();
});

async function boxOf(page: Page, selector: string) {
  const box = await page.locator(selector).boundingBox();
  expect(box, `Missing visible element: ${selector}`).not.toBeNull();
  return box!;
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const result = await page.evaluate(() => {
    const clientWidth = document.documentElement.clientWidth;
    const scrollWidth = document.documentElement.scrollWidth;
    const content = document.querySelector("main.content");
    const contentRight = content ? content.getBoundingClientRect().right : clientWidth;
    const overflows: string[] = [];
    for (const el of document.querySelectorAll("main.content > *, .card, .dash-card")) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.right > contentRight + 2) {
        overflows.push(`${el.tagName}.${el.className}:${Math.round(rect.right)}>${Math.round(contentRight)}`);
      }
    }
    return { scrollWidth, clientWidth, overflows };
  });
  expect(
    result.scrollWidth,
    `Poziomy overflow w widoku ${label}: scrollWidth=${result.scrollWidth} > clientWidth=${result.clientWidth}`,
  ).toBeLessThanOrEqual(result.clientWidth);
  expect(result.overflows, `Przepełnione elementy w widoku ${label}`).toEqual([]);
}

describe("E2E: Geometria układu i stabilność nawigacji (desktop + mobile)", () => {
  it("1. Desktop 1280x800 i 1440x900: przejście Klient -> Terminal -> Sztab (przed i po logowaniu) nie przesuwa paska górnego ani zakładek", async () => {
    const dev = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "DesktopLayout", { desktop: true });
    try {
      for (const vp of [
        { width: 1280, height: 800 },
        { width: 1440, height: 900 },
      ]) {
        await dev.page.setViewportSize(vp);
        await dev.openRole("client", { demo: true });

        const clientHeader = await boxOf(dev.page, "header.topbar");
        const clientTabs = await boxOf(dev.page, "nav.tabs");
        await assertNoHorizontalOverflow(dev.page, `client@${vp.width}`);

        // Kliknięcie zakładki Terminal
        await dev.page.locator("nav.tabs a.tab[href='/terminal']").click();
        await dev.page.locator("section.terminal-head").waitFor({ state: "visible" });
        const termHeader = await boxOf(dev.page, "header.topbar");
        const termTabs = await boxOf(dev.page, "nav.tabs");
        expect(Math.abs(termHeader.x - clientHeader.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(termHeader.width - clientHeader.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(termTabs.x - clientTabs.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(termTabs.width - clientTabs.width)).toBeLessThanOrEqual(1);
        await assertNoHorizontalOverflow(dev.page, `terminal@${vp.width}`);

        // Kliknięcie zakładki Sztab (ekran logowania)
        await dev.page.locator("nav.tabs a.tab[href='/dashboard']").click();
        await dev.page.locator("form.dash-login").waitFor({ state: "visible" });
        const dashOutHeader = await boxOf(dev.page, "header.topbar");
        const dashOutTabs = await boxOf(dev.page, "nav.tabs");
        expect(Math.abs(dashOutHeader.x - clientHeader.x), "Topbar na Sztabie nie może skoczyć w lewo").toBeLessThanOrEqual(1);
        expect(Math.abs(dashOutHeader.width - clientHeader.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(dashOutTabs.x - clientTabs.x), "Zakładki na Sztabie nie mogą skoczyć w lewo").toBeLessThanOrEqual(1);
        expect(Math.abs(dashOutTabs.width - clientTabs.width)).toBeLessThanOrEqual(1);

        const loginBox = await boxOf(dev.page, "form.dash-login");
        const chromeCenterX = dashOutHeader.x + dashOutHeader.width / 2;
        const bodyBox = await boxOf(dev.page, "body");
        expect(
          Math.abs(loginBox.x + loginBox.width / 2 - chromeCenterX),
          "Formularz logowania Sztabu musi być wyśrodkowany względem osi nagłówka",
        ).toBeLessThanOrEqual(1.5);
        expect(
          Math.abs(loginBox.x + loginBox.width / 2 - (bodyBox.x + bodyBox.width / 2)),
          "Formularz logowania Sztabu musi być wyśrodkowany w obszarze roboczym",
        ).toBeLessThanOrEqual(1.5);
        await assertNoHorizontalOverflow(dev.page, `dashboard-login@${vp.width}`);

        // Logowanie do Sztabu i ponowne sprawdzenie stabilności paska górnego i zakładek
        await dev.loginStaff(runtime.staffToken);
        const dashInHeader = await boxOf(dev.page, "header.topbar");
        const dashInTabs = await boxOf(dev.page, "nav.tabs");
        expect(Math.abs(dashInHeader.x - clientHeader.x), "Topbar po zalogowaniu do Sztabu nie może skoczyć w lewo").toBeLessThanOrEqual(1);
        expect(Math.abs(dashInHeader.width - clientHeader.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(dashInTabs.x - clientTabs.x), "Zakładki po zalogowaniu do Sztabu nie mogą skoczyć w lewo").toBeLessThanOrEqual(1);
        expect(Math.abs(dashInTabs.width - clientTabs.width)).toBeLessThanOrEqual(1);
        await assertNoHorizontalOverflow(dev.page, `dashboard-logged@${vp.width}`);

        // Wylogowanie przed kolejną rozdzielczością w pętli
        await dev.page.locator("header.dash-head button[data-action='logout']").click();
        await dev.page.locator("form.dash-login").waitFor({ state: "visible" });
      }

      dev.assertCleanRuntime();
    } finally {
      await dev.close();
    }
  });

  it("2. Mobile 360x800, 390x844 i Tablet 768x1024: zero poziomego przepełnienia, cele dotykowe >= 48 px, wypełnione widoki PL/EN", async () => {
    const mobile = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "ResponsiveChecker");
    try {
      await mobile.openRole("client", { demo: true });
      await mobile.issueClientCertificateOnline();

      await mobile.openRole("dashboard", { demo: true });
      await mobile.loginStaff(runtime.staffToken);
      const code = await mobile.issueActivationCodeFromDashboard(2);

      await mobile.openRole("terminal", { demo: true });
      await mobile.activateTerminal(2, code);

      // Jedna transakcja na 360x800, aby wypełnić log-table, QrDisplay, StatusScreen i ConsumptionChart
      await mobile.page.setViewportSize({ width: 360, height: 800 });
      const qr1 = await mobile.createTerminalSaleQr("25", "Żywność");
      await assertNoHorizontalOverflow(mobile.page, "terminal-qr@360");

      await mobile.openRole("client", { demo: true });
      const qr2 = await mobile.clientPayForQr1(qr1.text, { amountContains: "25,00" });
      await assertNoHorizontalOverflow(mobile.page, "client-qr@360");
      await mobile.clientFinishQrView();

      await mobile.openRole("terminal", { demo: true });
      await mobile.page.locator("button.btn-ghost", { hasText: /Pokaż ostatni kod|Show last code/ }).click();
      const status = await mobile.terminalAcceptQr2(qr2.text);
      expect(status.kind).toBe("success");
      await mobile.terminalNextCustomer();

      const syncBtn = mobile.page.locator("button", { hasText: /Synchronizuj z Centralą|Sync with central server/ });
      if (await syncBtn.isEnabled()) {
        await syncBtn.click();
      }
      await mobile.page
        .locator("p.banner-success, p:has-text('Zsynchronizowano automatycznie'), p:has-text('Synced automatically')")
        .first()
        .waitFor({ state: "visible", timeout: 10_000 });

      for (const vp of [
        { width: 360, height: 800 },
        { width: 390, height: 844 },
        { width: 768, height: 1024 },
      ]) {
        await mobile.page.setViewportSize(vp);

        await mobile.openRole("client", { demo: true });
        const brandBox = await boxOf(mobile.page, ".brand");
        const rightBox = await boxOf(mobile.page, ".topbar-right");
        const langBox = await boxOf(mobile.page, "button.lang-toggle");
        const payBox = await boxOf(mobile.page, "button.btn-pay");
        expect(
          brandBox.x + brandBox.width,
          `Kolizja marki i badge'y w nagłówku przy szerokości ${vp.width} px`,
        ).toBeLessThanOrEqual(rightBox.x + 1);
        expect(langBox.height, "Przycisk języka musi mieć >= 48 px").toBeGreaterThanOrEqual(48);
        expect(langBox.width, "Przycisk języka musi mieć szerokość >= 48 px").toBeGreaterThanOrEqual(48);
        expect(payBox.height, "Główny przycisk Zapłać musi mieć >= 48 px").toBeGreaterThanOrEqual(48);
        await assertNoHorizontalOverflow(mobile.page, `client@${vp.width}`);

        await mobile.openRole("terminal", { demo: true });
        await assertNoHorizontalOverflow(mobile.page, `terminal@${vp.width}`);

        await mobile.openRole("dashboard", { demo: true });
        await mobile.page.locator("table.dash-table tr[data-merchant-id='2']").waitFor({ state: "visible" });
        const smallBtnBox = await boxOf(mobile.page, "table.dash-table button.dash-btn-small >> nth=0");
        expect(smallBtnBox.height, "Przyciski w tabeli Sztabu muszą mieć >= 48 px").toBeGreaterThanOrEqual(48);
        await assertNoHorizontalOverflow(mobile.page, `dashboard@${vp.width}`);
      }

      // Weryfikacja angielskiej wersji językowej (?lang=en -> "e-Prescriptions") przy 360x800
      await mobile.page.setViewportSize({ width: 360, height: 800 });
      await mobile.page.locator("button.lang-toggle").click();
      await mobile.page.locator("h1", { hasText: "Crisis staff" }).waitFor({ state: "visible" });
      await assertNoHorizontalOverflow(mobile.page, "dashboard-en@360");
      await mobile.page.locator("nav.tabs a.tab[href='/terminal']").click();
      await mobile.page.locator("section.terminal-head").waitFor({ state: "visible" });
      await assertNoHorizontalOverflow(mobile.page, "terminal-en@360");

      mobile.assertCleanRuntime();
    } finally {
      await mobile.close();
    }
  });
});
