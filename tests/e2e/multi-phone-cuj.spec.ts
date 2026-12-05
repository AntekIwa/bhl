// E2E Suite 2: Wielotelefonowe symulacje w prawdziwej przeglądarce (izolowane konteksty + prawdziwy backend).
// Rozdzielone na niezależne scenariusze, aby błąd w jednym nie maskował wyników pozostałych w pętli /goal:
//   Test 1: Pełny cykl CUJ 1–4 + 409 Lease Conflict + offline SW reload + retry/cancel płatności + Sztab.
//   Test 2: Anulowanie niezeskanowanej e-Recepty w UI (senior nie może stracić Insuliny!).
//   Test 3: Oszust NIE oszukuje w przeglądarce -> 0 fałszywych alarmów w Sztabie („Brak wykrytych nadużyć”).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEMO_CITIZENS } from "@mtarcza/core";
import { SimulatedPhone } from "./helpers/phone.js";
import { startE2eRuntime, type E2eRuntime } from "./helpers/runtime.js";

let runtime: E2eRuntime;

beforeEach(async () => {
  runtime = await startE2eRuntime();
});

afterEach(async () => {
  await runtime.close();
});

describe("E2E: Symulacje wielotelefonowe w przeglądarce (CUJ 1–4, stany, oszust oszukuje vs nie oszukuje)", () => {
  it("1. Pełny cykl CUJ 1–4: 409 na 2. telefonie -> tryb samolotowy -> CUJ 1/2/3/4 -> sync -> Panel Sztabu", async () => {
    const phoneSenior = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "Phone_Senior");
    const phoneHonest = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "Phone_Honest");
    const phoneFraud = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "Phone_Fraud");
    const phoneFraudClone = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "Phone_Fraud_2ndDevice");
    const termMokotow = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "Terminal_Mokotow");
    const termWola = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "Terminal_Wola");
    const dashboard = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "Screen_Dashboard", { desktop: true });

    const allPhones = [phoneSenior, phoneHonest, phoneFraud, phoneFraudClone, termMokotow, termWola, dashboard];

    try {
      // --- FAZA 1 (ONLINE): Certyfikaty + 409 Conflict na 2. telefonie ---
      await Promise.all([
        phoneSenior.openRole("client", { demo: true }),
        phoneHonest.openRole("client", { demo: true }),
        phoneFraud.openRole("client", { demo: true }),
        phoneFraudClone.openRole("client", { demo: true }),
        termMokotow.openRole("terminal", { demo: true }),
        termWola.openRole("terminal", { demo: true }),
        dashboard.openRole("dashboard", { demo: true }),
      ]);

      await Promise.all([
        phoneSenior.waitForServiceWorkerReady(),
        phoneHonest.waitForServiceWorkerReady(),
        phoneFraud.waitForServiceWorkerReady(),
        termMokotow.waitForServiceWorkerReady(),
        termWola.waitForServiceWorkerReady(),
        dashboard.loginDashboard(),
      ]);

      for (const id of [1, 2, 3]) await termMokotow.activateMerchantViaUi(runtime.apiUrl, id);
      for (const id of [4, 6]) await termWola.activateMerchantViaUi(runtime.apiUrl, id);

      await phoneSenior.selectClientProfile("senior");
      await phoneSenior.issueClientCertificateOnline();

      await phoneHonest.selectClientProfile("honest");
      await phoneHonest.issueClientCertificateOnline();

      await phoneFraud.selectClientProfile("fraud");
      await phoneFraud.issueClientCertificateOnline();

      // Drugi telefon tego samego obywatela -> 409 ACTIVE_LEASE_CONFLICT w UI
      phoneFraudClone.allowExpectedConsoleError(/Aktywny certyfikat|ACTIVE_LEASE_CONFLICT/i);
      await phoneFraudClone.selectClientProfile("fraud");
      await phoneFraudClone.page.locator("button:has-text('Pobierz certyfikat (online)')").click();
      await phoneFraudClone.page.locator(".banner-error").waitFor({ state: "visible", timeout: 10_000 });
      const conflictErr = (await phoneFraudClone.page.locator(".banner-error").textContent()) ?? "";
      expect(conflictErr).toMatch(/409|ACTIVE_LEASE_CONFLICT|innym telefonie|aktywny certyfikat/i);
      expect(await phoneFraudClone.page.locator("section.wallet-card").count()).toBe(0);

      // --- FAZA 2 (OFFLINE): Przejście w tryb samolotowy i reload przez SW ---
      await Promise.all([
        phoneSenior.setOffline(true),
        phoneHonest.setOffline(true),
        phoneFraud.setOffline(true),
        termMokotow.setOffline(true),
        termWola.setOffline(true),
      ]);

      await phoneHonest.reloadAndMeasureMs();
      expect(await phoneHonest.visibleText()).toContain("OFFLINE");
      expect(await phoneHonest.visibleText()).toContain("300,00 PLN");

      // --- FAZA 3 (CUJ 1): Zakup 45 PLN w Sklepie Spożywczym Kłos (Mokotów) ---
      await termMokotow.selectMerchant(2);
      const cuj1Qr1 = await termMokotow.createTerminalSaleQr("45", "Żywność");
      expect(cuj1Qr1.overBudget, "CUJ 1 QR #1 przekroczył budżet 650 B").toBe(false);

      const cuj1Qr2 = await phoneHonest.clientPayForQr1(cuj1Qr1.text, {
        merchantName: "Sklep Spożywczy Kłos",
        amountContains: "45,00",
      });
      expect(cuj1Qr2.overBudget, "CUJ 1 QR #2 przekroczył budżet 650 B").toBe(false);
      await phoneHonest.clientFinishQrView();

      const cuj1Commit = await termMokotow.terminalAcceptQr2(cuj1Qr2.text);
      expect(cuj1Commit.kind).toBe("success");
      expect(cuj1Commit.title).toContain("ZAAKCEPTOWANO");
      expect(cuj1Commit.fullText).toContain("45,00 PLN");
      await termMokotow.terminalNextCustomer();

      // Reload offline po transakcji: stan klienta i terminala musi przetrwać w IndexedDB
      await phoneHonest.reloadAndMeasureMs();
      expect(await phoneHonest.visibleText()).toContain("255,00 PLN");
      await termMokotow.reloadAndMeasureMs();
      expect(await termMokotow.visibleText()).toContain("Rejestr rozliczeniowy (1)");

      // --- FAZA 4: Idempotentne „Pokaż kod ponownie” + „Anuluj (wycofaj numer tx)” (pieniądze) ---
      const abortQr1 = await termMokotow.createTerminalSaleQr("20", "Woda");
      const abortQr2 = await phoneHonest.clientPayForQr1(abortQr1.text, { amountContains: "20,00" });
      await phoneHonest.clientFinishQrView();
      expect(await phoneHonest.visibleText()).toContain("235,00 PLN");

      await phoneHonest.page.locator("button:has-text('Pokaż kod ponownie')").click();
      expect((await phoneHonest.readDisplayedQr()).text).toBe(abortQr2.text);
      await phoneHonest.clientFinishQrView();

      await phoneHonest.page.locator("button:has-text('Anuluj (wycofaj numer tx)')").click();
      await phoneHonest.page.locator("text=255,00 PLN").waitFor({ state: "visible", timeout: 5_000 });
      await termMokotow.page.locator("button:has-text('Anuluj transakcję')").click();

      // --- FAZA 5 (CUJ 2): Darmowa e-Recepta w Aptece Centrum + blokada klonu w Aptece Wola ---
      await termMokotow.selectMerchant(1); // Apteka Centrum
      await phoneSenior.takeClientSnapshot();
      const rx1Qr1 = await termMokotow.createTerminalRxQr();
      const rx1Qr2 = await phoneSenior.clientPayForQr1(rx1Qr1.text, { merchantName: "Apteka Centrum" });
      await phoneSenior.clientFinishQrView();
      const rx1Commit = await termMokotow.terminalAcceptQr2(rx1Qr2.text);
      expect(rx1Commit.kind).toBe("success");
      expect(rx1Commit.fullText).toContain("Insulina 100 j.m.");
      await termMokotow.terminalNextCustomer();

      // Kurier przenosi Gossip z Apteki Centrum (Mokotów) do Apteki Wola (Wola)
      const cApt1Qr1 = await termMokotow.createTerminalSaleQr("10", "Leki");
      const cApt1Qr2 = await phoneHonest.clientPayForQr1(cApt1Qr1.text);
      await phoneHonest.clientFinishQrView();
      expect((await termMokotow.terminalAcceptQr2(cApt1Qr2.text)).kind).toBe("success");
      await termMokotow.terminalNextCustomer();

      await termWola.selectMerchant(4); // Apteka Wola
      const cApt2Qr1 = await termWola.createTerminalSaleQr("15", "Leki");
      const cApt2Qr2 = await phoneHonest.clientPayForQr1(cApt2Qr1.text);
      await phoneHonest.clientFinishQrView();
      expect((await termWola.terminalAcceptQr2(cApt2Qr2.text)).kind).toBe("success");
      await termWola.terminalNextCustomer();

      // Rollback + klon e-Recepty w Aptece Wola -> RX_ALREADY_DISPENSED!
      await phoneSenior.simulateClientRollback();
      const rxCloneQr1 = await termWola.createTerminalRxQr();
      const rxCloneQr2 = await phoneSenior.clientPayForQr1(rxCloneQr1.text, { merchantName: "Apteka Wola" });
      await phoneSenior.clientFinishQrView();
      const rxCloneRes = await termWola.terminalAcceptQr2(rxCloneQr2.text);
      expect(rxCloneRes.kind).toBe("error");
      expect(rxCloneRes.fullText).toContain("RX_ALREADY_DISPENSED");
      await termWola.terminalNextCustomer();

      // --- FAZA 6 (CUJ 3): Atak Rollback oszusta zatrzymany offline przez Gossip (Kłos -> Piekarnia Róg) ---
      await phoneFraud.takeClientSnapshot();
      await termMokotow.selectMerchant(2); // Kłos
      const fraud1Qr1 = await termMokotow.createTerminalSaleQr("80", "Żywność");
      const fraud1Qr2 = await phoneFraud.clientPayForQr1(fraud1Qr1.text, { amountContains: "80,00" });
      await phoneFraud.clientFinishQrView();
      expect((await termMokotow.terminalAcceptQr2(fraud1Qr2.text)).kind).toBe("success");
      await termMokotow.terminalNextCustomer();

      // Kurier: Kłos -> Piekarnia Róg
      const cKlosQr1 = await termMokotow.createTerminalSaleQr("10", "Woda");
      const cKlosQr2 = await phoneHonest.clientPayForQr1(cKlosQr1.text);
      await phoneHonest.clientFinishQrView();
      expect((await termMokotow.terminalAcceptQr2(cKlosQr2.text)).kind).toBe("success");
      await termMokotow.terminalNextCustomer();

      await termMokotow.selectMerchant(3); // Piekarnia Róg
      const cRogQr1 = await termMokotow.createTerminalSaleQr("12", "Żywność");
      const cRogQr2 = await phoneHonest.clientPayForQr1(cRogQr1.text);
      await phoneHonest.clientFinishQrView();
      expect((await termMokotow.terminalAcceptQr2(cRogQr2.text)).kind).toBe("success");
      await termMokotow.terminalNextCustomer();

      // Oszust robi Rollback -> FORK_DETECTED w Piekarni Róg!
      await phoneFraud.simulateClientRollback();
      const fraud2Qr1 = await termMokotow.createTerminalSaleQr("80", "Żywność");
      const fraud2Qr2 = await phoneFraud.clientPayForQr1(fraud2Qr1.text);
      await phoneFraud.clientFinishQrView();
      const fraud2Res = await termMokotow.terminalAcceptQr2(fraud2Qr2.text);
      expect(fraud2Res.kind).toBe("error");
      expect(fraud2Res.fullText).toContain("FORK_DETECTED");
      await termMokotow.terminalNextCustomer();

      // --- FAZA 7 (CUJ 4): Nieprzechwycony fork w Punkcie Wody (Wola) + powrót sieci + sync + Sztab ---
      await phoneFraud.simulateClientRollback();
      await termWola.selectMerchant(6); // Punkt Wody (bez kuriera -> przechodzi offline)
      const fraud3Qr1 = await termWola.createTerminalSaleQr("80", "Woda");
      const fraud3Qr2 = await phoneFraud.clientPayForQr1(fraud3Qr1.text);
      await phoneFraud.clientFinishQrView();
      expect((await termWola.terminalAcceptQr2(fraud3Qr2.text)).kind).toBe("success");
      await termWola.terminalNextCustomer();

      await termMokotow.setOffline(false);
      await termWola.setOffline(false);

      for (const merchantId of [1, 2, 3]) {
        await termMokotow.selectMerchant(merchantId);
        await termMokotow.page.locator("button:has-text('Synchronizuj z Centralą')").click();
        await termMokotow.page.locator(".banner-success").waitFor({ state: "visible", timeout: 10_000 });
      }
      for (const merchantId of [4, 6]) {
        await termWola.selectMerchant(merchantId);
        await termWola.page.locator("button:has-text('Synchronizuj z Centralą')").click();
        await termWola.page.locator(".banner-success").waitFor({ state: "visible", timeout: 10_000 });
      }

      // Weryfikacja Panelu Sztabu Kryzysowego (/dashboard)
      await dashboard.page.locator("button:has-text('Odśwież')").click();
      await dashboard.page.locator("text=Podwójne wydanie").waitFor({ state: "visible", timeout: 10_000 });
      const dashText = await dashboard.visibleText();

      const fraudCitizen = DEMO_CITIZENS.find((c) => c.profileId === "fraud")!;
      expect(dashText).toContain("Podwójne wydanie — Oszust");
      expect(dashText).toContain(fraudCitizen.bankAccountId);
      expect(dashText).toContain("Sklonowana e-Recepta");
      expect(dashText).toContain("Apteka Centrum");
      expect(dashText).toContain("Apteka Wola");
      expect(dashText).toContain("Mokotów");
      expect(dashText).toContain("Wola");

      // Prywatność na Dashboardzie: zero nazwy leku i zero peselHash!
      expect(dashText, "Dashboard NIE może ujawniać nazwy leku Insulina!").not.toContain("Insulina");
      for (const c of DEMO_CITIZENS.slice(0, 3)) {
        expect(dashText).not.toContain(c.peselHash);
      }

      for (const p of allPhones) p.assertCleanRuntime();
    } finally {
      await Promise.all(allPhones.map((p) => p.close()));
    }
  });

  it("2. Anulowanie niezeskanowanej e-Recepty w UI MUSI przywrócić stan (aktywna) dla Seniora 65+", async () => {
    const phoneSenior = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "SeniorCancelRx");
    const termApteka = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "AptekaCancelRx");
    try {
      await phoneSenior.openRole("client", { demo: true });
      await phoneSenior.selectClientProfile("senior");
      await phoneSenior.issueClientCertificateOnline();

      await termApteka.openRole("terminal", { demo: true });
      await termApteka.activateAllTerminalsViaDemo();
      await termApteka.selectMerchant(1); // Apteka Centrum

      await phoneSenior.setOffline(true);
      await termApteka.setOffline(true);

      const qr1 = await termApteka.createTerminalRxQr();
      await phoneSenior.clientPayForQr1(qr1.text, { merchantName: "Apteka Centrum", amountContains: "0,00" });
      await phoneSenior.clientFinishQrView();

      // Farmaceuta nie zeskanował kodu -> Senior klika „Anuluj (wycofaj numer tx)”
      await phoneSenior.page.locator("button:has-text('Anuluj (wycofaj numer tx)')").click();
      await termApteka.page.locator("button:has-text('Anuluj transakcję')").click();

      expect(
        await phoneSenior.visibleText(),
        "Po anulowaniu niezeskanowanej e-Recepty w UI Insulina MUSI wrócić do stanu (aktywna), inaczej senior trwale traci lek!",
      ).toContain("(aktywna)");

      phoneSenior.assertCleanRuntime();
      termApteka.assertCleanRuntime();
    } finally {
      await phoneSenior.close();
      await termApteka.close();
    }
  });

  it("3. Oszust NIE oszukuje w przeglądarce: uczciwe zakupy w 2 dzielnicach -> 0 alertów w Sztabie", async () => {
    const phoneFraudHonest = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "HonestFraudster");
    const term = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "HonestTerminal");
    const dashboard = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "HonestDashboard", { desktop: true });
    try {
      await phoneFraudHonest.openRole("client", { demo: true });
      await phoneFraudHonest.selectClientProfile("fraud");
      await phoneFraudHonest.issueClientCertificateOnline();

      await term.openRole("terminal", { demo: true });
      await term.activateAllTerminalsViaDemo();
      await phoneFraudHonest.setOffline(true);
      await term.setOffline(true);

      // Zakup 1: 50 PLN w Kłosie (Mokotów)
      await term.selectMerchant(2);
      const q1 = await term.createTerminalSaleQr("50", "Żywność");
      const r1 = await phoneFraudHonest.clientPayForQr1(q1.text, { amountContains: "50,00" });
      await phoneFraudHonest.clientFinishQrView();
      expect((await term.terminalAcceptQr2(r1.text)).kind).toBe("success");
      await term.terminalNextCustomer();

      // Zakup 2: 30 PLN w Market Wola (Wola) — bez rollbacku!
      await term.selectMerchant(5);
      const q2 = await term.createTerminalSaleQr("30", "Woda");
      const r2 = await phoneFraudHonest.clientPayForQr1(q2.text, { amountContains: "30,00" });
      await phoneFraudHonest.clientFinishQrView();
      expect((await term.terminalAcceptQr2(r2.text)).kind).toBe("success");
      await term.terminalNextCustomer();

      expect(await phoneFraudHonest.visibleText()).toContain("220,00 PLN");

      // Sync i sprawdzenie Sztabu: ZERO fałszywych alertów
      await term.setOffline(false);
      for (const id of [2, 5]) {
        await term.selectMerchant(id);
        await term.page.locator("button:has-text('Synchronizuj z Centralą')").click();
        await term.page.locator(".banner-success").waitFor({ state: "visible", timeout: 10_000 });
      }

      await dashboard.openRole("dashboard", { demo: true });
      await dashboard.loginDashboard();
      await dashboard.page.locator("text=Brak wykrytych nadużyć").waitFor({ state: "visible", timeout: 10_000 });
      const text = await dashboard.visibleText();
      expect(text).toContain("Brak wykrytych nadużyć");
      expect(text).toContain("80,00 PLN");
      expect(text).toContain("Mokotów");
      expect(text).toContain("Wola");
      expect(text).not.toContain("KRYTYCZNE");

      phoneFraudHonest.assertCleanRuntime();
      term.assertCleanRuntime();
      dashboard.assertCleanRuntime();
    } finally {
      await phoneFraudHonest.close();
      await term.close();
      await dashboard.close();
    }
  });
});
