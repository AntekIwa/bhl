// E2E Suite 1: Izolacja ról, kontrola widoczności elementów, izolacja stanów IndexedDB,
// wymagania wizualne OLED/dostępności, brak wycieków PII/danych medycznych w DOM oraz prawdziwy offline reload (SW).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEMO_CITIZENS, DEMO_MERCHANTS } from "@mtarcza/core";
import { SimulatedPhone } from "./helpers/phone.js";
import { startE2eRuntime, type E2eRuntime } from "./helpers/runtime.js";

let runtime: E2eRuntime;

beforeAll(async () => {
  runtime = await startE2eRuntime();
});

afterAll(async () => {
  await runtime.close();
});

describe("E2E: Izolacja ról, widoczność kontrolek, OLED, prywatność DOM i offline Service Worker", () => {
  it("1. Brak przeciekania interfejsu między rolami (Klient / Terminal / Sztab) oraz brak wycieku PESEL/bankAccountId w DOM", async () => {
    const phone = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "RoleInspector");
    try {
      // --- Rola KLIENT (/) w trybie normalnym (bez ?demo=1) ---
      await phone.openRole("client");
      const clientText = await phone.visibleText();

      // W trybie zwykłego obywatela brak paska zakładek oraz brak panelu demo/ataków
      expect(await phone.page.locator("nav.tabs").count()).toBe(0);
      expect(await phone.page.locator("details.demo-panel").count()).toBe(0);

      // Widok klienta nie może pokazywać kontrolek Terminala ani Sztabu
      expect(clientText).not.toContain("Punkt sprzedaży");
      expect(clientText).not.toContain("Rejestr rozliczeniowy");
      expect(clientText).not.toContain("Stan lokalny terminala");
      expect(clientText).not.toContain("Synchronizuj z Centralą");
      expect(clientText).not.toContain("Sztab kryzysowy");
      expect(clientText).not.toContain("Rozliczenia sklepów");
      expect(clientText).not.toContain("Konto do windykacji");
      expect(await phone.page.locator("button.btn-pay").isDisabled()).toBe(true);

      // Brak wycieku PESEL hash lub numeru konta bankowego na widoku klienta
      for (const c of DEMO_CITIZENS) {
        expect(clientText).not.toContain(c.peselHash);
        expect(clientText).not.toContain(c.bankAccountId);
      }

      // W trybie ?demo=1 panel demo jest widoczny, ale domyślnie zwinięty
      await phone.openRole("client", { demo: true });
      const demoOpen = await phone.page.locator("details.demo-panel").evaluate((el) => (el as HTMLDetailsElement).open);
      expect(demoOpen, "Panel demo powinien być domyślnie zwinięty").toBe(false);

      // --- Rola TERMINAL (/terminal) w trybie normalnym ---
      await phone.openRole("terminal", { demo: false });
      const termText = await phone.visibleText();

      expect(await phone.page.locator("nav.tabs").count()).toBe(0);
      expect(termText).toContain("Punkt sprzedaży");
      expect(termText).toContain("Aktywuj terminal");
      expect(termText).not.toContain("Saldo offline");
      expect(termText).not.toContain("Symuluj Rollback");
      expect(termText).not.toContain("Zapisz stan (snapshot)");
      expect(termText).not.toContain("Sztab kryzysowy");
      expect(termText).not.toContain("Konto do windykacji");
      for (const c of DEMO_CITIZENS) {
        expect(termText).not.toContain(c.peselHash);
        expect(termText).not.toContain(c.bankAccountId);
      }

      // --- Rola SZTAB (/dashboard): wymaga logowania tokenem sztabu ---
      await phone.openRole("dashboard");
      await phone.page.locator("#staff-token").waitFor({ state: "visible" });
      expect(await phone.visibleText()).not.toContain("Rozliczenia sklepów");

      await phone.loginStaff(runtime.staffToken);
      await phone.page.locator("h1:has-text('Sztab kryzysowy')").waitFor({ state: "visible" });
      const dashText = await phone.visibleText();

      expect(dashText).toContain("Sztab kryzysowy");
      expect(dashText).not.toContain("Punkt sprzedaży");
      expect(dashText).not.toContain("Wystaw kod");
      expect(dashText).not.toContain("Symuluj Rollback");
      expect(dashText).not.toContain("Insulina");
      for (const c of DEMO_CITIZENS) {
        expect(dashText).not.toContain(c.peselHash);
      }

      phone.assertCleanRuntime();
    } finally {
      await phone.close();
    }
  });

  it("2. Tryb e-Recepta (0 PLN) dostępny WYŁĄCZNIE dla aptek (#1 i #4), a ZABLOKOWANY w sklepach/piekarni/punkcie wody", async () => {
    const dash = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "DashGating", { desktop: true });
    const term = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "TerminalGating");
    try {
      await dash.openRole("dashboard");
      await dash.loginStaff(runtime.staffToken);
      await term.openRole("terminal");

      for (const m of DEMO_MERCHANTS) {
        const code = await dash.issueActivationCodeFromDashboard(m.merchantId);
        await term.activateTerminal(m.merchantId, code);
        const rxToggleCount = await term.page.locator("button:has-text('e-Recepta (0 PLN)')").count();
        if (m.merchantType === "PHARMACY") {
          expect(rxToggleCount, `Apteka ${m.name} MUSI mieć przycisk e-Recepta (0 PLN)`).toBe(1);
        } else {
          expect(rxToggleCount, `Punkt niebędący apteką (${m.name}) NIE może mieć opcji e-Recepta (0 PLN)`).toBe(0);
        }
      }

      dash.assertCleanRuntime();
      term.assertCleanRuntime();
    } finally {
      await dash.close();
      await term.close();
    }
  });

  it("3. Izolacja profili klienta (Senior 65+ ma e-Receptę Insulina, Uczciwy Klient i Oszust NIE widzą recepty Seniora)", async () => {
    const phone = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "ProfileIsolation");
    try {
      await phone.openRole("client", { demo: true });

      // Senior 65+ pobiera certyfikat -> widzi aktywną e-Receptę
      await phone.selectClientProfile("senior");
      await phone.issueClientCertificateOnline();
      expect(await phone.visibleText()).toContain("Insulina 100 j.m.");
      expect(await phone.visibleText()).toContain("(aktywna)");
      expect(await phone.page.locator("button.btn-pay").isEnabled()).toBe(true);
      // Rollback musi być zablokowany zanim użytkownik zapisze snapshot
      await phone.openDemoPanel();
      expect(await phone.page.locator("button:has-text('Symuluj Rollback')").isDisabled()).toBe(true);

      // Przełączenie na Uczciwy Klient -> osobny portfel, ZERO recept Seniora
      await phone.selectClientProfile("honest");
      expect(await phone.visibleText()).not.toContain("Insulina");
      await phone.issueClientCertificateOnline();
      expect(await phone.visibleText()).not.toContain("Insulina");
      expect(await phone.visibleText()).toContain("300,00 PLN");

      // Przełączenie na Oszust -> również ZERO recept Seniora
      await phone.selectClientProfile("fraud");
      expect(await phone.visibleText()).not.toContain("Insulina");

      phone.assertCleanRuntime();
    } finally {
      await phone.close();
    }
  });

  it("4. Ścisła izolacja IndexedDB per merchantId na Terminalu (Sklep Kłos != Piekarnia Róg)", async () => {
    const dash = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "IsoDash", { desktop: true });
    const client = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "IsoClient");
    const term = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "IsoTerminal");
    try {
      await dash.openRole("dashboard");
      await dash.loginStaff(runtime.staffToken);
      const codeKlos = await dash.issueActivationCodeFromDashboard(2);
      const codeRog = await dash.issueActivationCodeFromDashboard(3);

      await term.openRole("terminal");
      await term.activateTerminal(2, codeKlos);
      await term.activateTerminal(3, codeRog);

      // Klient pobiera certyfikat PO aktywacji terminali (zabiera aktualny katalog kluczy)
      await client.openRole("client", { demo: true });
      await client.selectClientProfile("client1");
      await client.issueClientCertificateOnline();

      await term.selectMerchant(2); // Sklep Spożywczy Kłos

      // Transakcja w Kłosie
      const qr1 = await term.createTerminalSaleQr("25", "Żywność");
      const qr2 = await client.clientPayForQr1(qr1.text, {
        merchantName: "Sklep Spożywczy Kłos",
        amountContains: "25,00",
      });
      await client.clientFinishQrView();
      const res = await term.terminalAcceptQr2(qr2.text);
      expect(res.kind).toBe("success");
      await term.terminalNextCustomer();

      // Kłos ma 1 transakcję w rejestrze i 1 portfel w CRDT
      expect(await term.visibleText()).toContain("Rejestr rozliczeniowy (1)");

      // Przełączamy na Piekarnię Róg (ID 3) -> MUSI mieć 0 transakcji i 0 portfeli w CRDT!
      await term.selectMerchant(3);
      expect(await term.visibleText()).toContain("Rejestr rozliczeniowy (0)");
      expect(await term.visibleText()).toContain("Brak transakcji.");
      const statValues = await term.page.locator(".stats .stat-value").allTextContents();
      expect(statValues.map((s) => s.trim())).toEqual(["0", "0", "0", "0"]);

      // Powrót do Kłosa -> stan z IndexedDB nadal zachowany!
      await term.selectMerchant(2);
      expect(await term.visibleText()).toContain("Rejestr rozliczeniowy (1)");

      dash.assertCleanRuntime();
      client.assertCleanRuntime();
      term.assertCleanRuntime();
    } finally {
      await dash.close();
      await client.close();
      await term.close();
    }
  });

  it("5. Specyfikacja OLED (#000000) i cele dotykowe >= 48 px na widoku mobilnym", async () => {
    const phone = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "OledCheck");
    try {
      await phone.openRole("client", { demo: true });

      const bgColor = await phone.page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(bgColor, "Tło aplikacji musi być czystą czernią OLED #000000").toBe("rgb(0, 0, 0)");

      const payBox = await phone.page.locator("button.btn-pay").boundingBox();
      expect(payBox).not.toBeNull();
      expect(payBox!.height, "Główny przycisk Zapłać musi mieć wysokość >= 48 px").toBeGreaterThanOrEqual(48);

      const tabs = phone.page.locator("nav.tabs a.tab");
      const tabCount = await tabs.count();
      expect(tabCount).toBe(3);
      for (let i = 0; i < tabCount; i++) {
        const box = await tabs.nth(i).boundingBox();
        expect(box!.height, `Zakładka nawigacji #${i} musi mieć wysokość >= 48 px`).toBeGreaterThanOrEqual(48);
      }

      phone.assertCleanRuntime();
    } finally {
      await phone.close();
    }
  });

  it("6. Prawdziwy offline reload z Service Workera: Klient, Terminal i Sztab działają bez sieci z zachowaniem stanu", async () => {
    const phone = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "OfflineSwPhone");
    try {
      // 1. Ładujemy aplikację online w trybie ?demo=1 (dostęp do wszystkich ról) i czekamy na SW
      await phone.openRole("client", { demo: true });
      await phone.waitForServiceWorkerReady();
      await phone.selectClientProfile("client2");
      await phone.issueClientCertificateOnline();

      // Zasilamy też cache Sztabu online, aby zweryfikować offline cache DashboardPage
      await phone.openRole("dashboard");
      await phone.loginStaff(runtime.staffToken);
      await phone.page.locator("text=Rozliczenia sklepów").waitFor({ state: "visible", timeout: 10_000 });
      await phone.openRole("client");

      // 2. Włączamy tryb samolotowy (offline!)
      await phone.setOffline(true);

      // Reload na / (Klient) — musi wstać z SW i pokazać Offline oraz zapisane saldo 300,00 PLN
      const reloadMs = await phone.reloadAndMeasureMs();
      expect(reloadMs, "Offline reload z Service Workera był rażąco wolny").toBeLessThan(5000);
      expect((await phone.visibleText()).toUpperCase()).toContain("OFFLINE");
      expect(await phone.visibleText()).toContain("300,00 PLN");

      // Przejście offline na /terminal — musi wstać z SW
      await phone.openRole("terminal");
      expect((await phone.visibleText()).toUpperCase()).toContain("OFFLINE");
      expect(await phone.visibleText()).toContain("Punkt sprzedaży");

      // Przejście offline na /dashboard — musi pokazać ostatni zapisany obraz z komunikatem braku sieci (nie crash!)
      await phone.openRole("dashboard");
      expect(await phone.visibleText()).toContain("Rozliczenia sklepów");
      expect(await phone.visibleText()).toContain("Brak sieci");

      phone.assertCleanRuntime();
    } finally {
      await phone.close();
    }
  });
});
