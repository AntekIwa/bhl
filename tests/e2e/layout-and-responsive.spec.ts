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
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, `Poziomy overflow w widoku ${label}: scrollWidth=${scrollWidth} > clientWidth=${clientWidth}`).toBeLessThanOrEqual(
    clientWidth,
  );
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
        await dev.page.locator("nav.tabs a.tab", { hasText: "Terminal" }).click();
        await dev.page.locator("section.terminal-head").waitFor({ state: "visible" });
        const termHeader = await boxOf(dev.page, "header.topbar");
        const termTabs = await boxOf(dev.page, "nav.tabs");
        expect(Math.abs(termHeader.x - clientHeader.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(termHeader.width - clientHeader.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(termTabs.x - clientTabs.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(termTabs.width - clientTabs.width)).toBeLessThanOrEqual(1);
        await assertNoHorizontalOverflow(dev.page, `terminal@${vp.width}`);

        // Kliknięcie zakładki Sztab (ekran logowania)
        await dev.page.locator("nav.tabs a.tab", { hasText: "Sztab" }).click();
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
        await dev.page.locator("header.dash-head button", { hasText: "Wyloguj" }).click();
        await dev.page.locator("form.dash-login").waitFor({ state: "visible" });
      }

      dev.assertCleanRuntime();
    } finally {
      await dev.close();
    }
  });

  it("2. Mobile 360x800, 390x844 i Tablet 768x1024: zero poziomego przepełnienia oraz brak kolizji w nagłówku", async () => {
    const mobile = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "ResponsiveChecker");
    try {
      await mobile.openRole("dashboard", { demo: true });
      await mobile.loginStaff(runtime.staffToken);
      const code = await mobile.issueActivationCodeFromDashboard(2);

      await mobile.openRole("terminal", { demo: true });
      await mobile.activateTerminal(2, code);

      for (const vp of [
        { width: 360, height: 800 },
        { width: 390, height: 844 },
        { width: 768, height: 1024 },
      ]) {
        await mobile.page.setViewportSize(vp);

        await mobile.openRole("client", { demo: true });
        const brandBox = await boxOf(mobile.page, ".brand");
        const rightBox = await boxOf(mobile.page, ".topbar-right");
        expect(
          brandBox.x + brandBox.width,
          `Kolizja marki i badge'y w nagłówku przy szerokości ${vp.width} px`,
        ).toBeLessThanOrEqual(rightBox.x + 1);
        await assertNoHorizontalOverflow(mobile.page, `client@${vp.width}`);

        await mobile.openRole("terminal", { demo: true });
        await assertNoHorizontalOverflow(mobile.page, `terminal@${vp.width}`);

        await mobile.openRole("dashboard", { demo: true });
        await mobile.page.locator("section[aria-label='Terminale']").waitFor({ state: "visible" });
        await assertNoHorizontalOverflow(mobile.page, `dashboard@${vp.width}`);
      }

      mobile.assertCleanRuntime();
    } finally {
      await mobile.close();
    }
  });
});
