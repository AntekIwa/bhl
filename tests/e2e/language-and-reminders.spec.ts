// E2E Suite 4: wersja angielska, przypomnienie o ważności certyfikatu i spokojne komunikaty.
//   - Przełącznik PL/EN w nagłówku i ?lang=en: wybór zapamiętany na urządzeniu, wspólny dla ról.
//   - Przypomnienie: ≤ 48 h przed końcem ważności (z „Odnów teraz”), po wygaśnięciu (płatność wstrzymana,
//     „Odnów certyfikat”), odnowienie na tym samym telefonie bez zwrotu certyfikatu.
//   - Spokojne komunikaty: klient i kasjer bez sieci wiedzą, że płatności działają dalej.
// Czas po stronie przeglądarki przesuwamy zegarem Playwrighta; Centrala działa w czasie rzeczywistym.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SimulatedPhone } from "./helpers/phone.js";
import { startE2eRuntime, type E2eRuntime } from "./helpers/runtime.js";

let runtime: E2eRuntime;

beforeAll(async () => {
  runtime = await startE2eRuntime();
});

afterAll(async () => {
  await runtime.close();
});

const DAY_MS = 86_400_000;

describe("E2E: wersja angielska, przypomnienie o ważności certyfikatu, spokojne komunikaty", () => {
  it("1. Przełącznik języka i ?lang=en: cały interfejs po angielsku, wybór przeżywa odświeżenie i dotyczy wszystkich ról", async () => {
    const phone = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "Lang");
    try {
      await phone.page.goto(`${runtime.baseUrl}/?lang=en`, { waitUntil: "domcontentloaded" });
      await phone.page.locator("header.topbar").waitFor({ state: "visible" });
      await phone.page.getByText("Download certificate (online)").waitFor({ state: "visible" });
      expect(await phone.page.locator("html").getAttribute("lang")).toBe("en");
      expect(phone.page.url(), "parametr znika z adresu").not.toContain("lang=");
      expect(await phone.visibleText()).toContain("mObywatel crisis module");

      // Przełącznik pokazuje język docelowy; po kliknięciu wszystko po polsku, bez przeładowania.
      const toggle = phone.page.locator("button.lang-toggle");
      expect(await toggle.textContent()).toBe("PL");
      await toggle.click();
      await phone.page.getByText("Pobierz certyfikat (online)").waitFor({ state: "visible" });
      expect(await phone.page.locator("html").getAttribute("lang")).toBe("pl");
      expect(await toggle.getAttribute("aria-label")).toBe("Switch to English");

      // Wybór zapamiętany: po odświeżeniu i na innych rolach tego telefonu.
      await toggle.click();
      await phone.reloadAndMeasureMs();
      await phone.page.getByText("Download certificate (online)").waitFor({ state: "visible" });
      await phone.openRole("terminal");
      await phone.page.getByText("Point of sale").waitFor({ state: "visible" });
      expect(await phone.visibleText()).toContain("Activate terminal");
      await phone.openRole("dashboard");
      await phone.page.getByRole("button", { name: "Sign in" }).waitFor({ state: "visible" });
      expect(await phone.visibleText()).not.toContain("Zaloguj");

      phone.assertCleanRuntime();
    } finally {
      await phone.close();
    }
  });

  it("2. Certyfikat: spokojny stan, przypomnienie ≤ 48 h, wygaśnięcie i odnowienie na tym samym telefonie", async () => {
    const client = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "Reminder");
    try {
      await client.context.clock.install();
      await client.openRole("client");
      await client.selectClientProfile("client1");
      await client.issueClientCertificateOnline();

      const calm = client.page.locator(".notice-calm");
      await calm.getByText("Jesteś przygotowany").waitFor({ state: "visible" });
      expect(await calm.textContent()).toMatch(/Certyfikat ważny jeszcze (7 dni|6 dni 23 h)\./);

      // Bez sieci: uspokajający komunikat zamiast alarmu.
      await client.setOffline(true);
      await calm.getByText("Spokojnie — brak internetu nie przeszkadza").waitFor({ state: "visible" });
      await client.setOffline(false);

      // 5,5 doby później: zostało ~1,5 doby -> przypomnienie z odnowieniem; płacić nadal można.
      await client.page.clock.fastForward(5.5 * DAY_MS);
      const warning = client.page.locator(".notice-warning");
      await warning.waitFor({ state: "visible" });
      expect(await warning.textContent()).toContain("Certyfikat wygasa za 1 dzień");
      expect(await warning.getByRole("button", { name: "Odnów teraz" }).isVisible()).toBe(true);
      expect(await client.page.locator("button.btn-pay").isEnabled()).toBe(true);

      // Offline nie da się odnowić: bez przycisku, za to informacja, że do końca ważności płaci normalnie.
      await client.setOffline(true);
      await warning.getByText("Do tego czasu płacisz normalnie").waitFor({ state: "visible" });
      expect(await warning.locator("button").count()).toBe(0);
      await client.setOffline(false);

      // Po terminie: płatności wstrzymane, odnowienie jednym przyciskiem.
      await client.page.clock.fastForward(2 * DAY_MS);
      const danger = client.page.locator(".notice-danger");
      await danger.getByText("Certyfikat wygasł — płatności offline są wstrzymane").waitFor({ state: "visible" });
      expect(await client.page.locator("button.btn-pay").isDisabled()).toBe(true);

      // Odnowienie (Centrala liczy ważność od swojego czasu): wracamy zegarem przeglądarki do teraźniejszości.
      await client.page.clock.setSystemTime(Date.now());
      await danger.getByRole("button", { name: "Odnów certyfikat" }).click();
      await client.page.clock.runFor(61_000); // odświeżenie odliczania na ekranie
      await calm.getByText("Jesteś przygotowany").waitFor({ state: "visible" });
      expect(await client.page.locator(".notice-danger, .notice-warning").count()).toBe(0);
      await client.page.locator("button.btn-pay:enabled").waitFor({ state: "visible", timeout: 5_000 });

      client.assertCleanRuntime();
    } finally {
      await client.close();
    }
  });

  it("3. Kasjer bez sieci: spokojny komunikat, że płatności działają, a paragony wyślą się same", async () => {
    const dash = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "DashCalm", { desktop: true });
    const term = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "TermCalm");
    try {
      await dash.openRole("dashboard");
      await dash.loginStaff(runtime.staffToken);
      const code = await dash.issueActivationCodeFromDashboard(5);
      await term.openRole("terminal");
      await term.activateTerminal(5, code);

      const notice = term.page.locator(".notice-calm");
      expect(await notice.count(), "online: bez komunikatu").toBe(0);
      await term.setOffline(true);
      await notice.getByText("Brak sieci — obsługuj klientów normalnie").waitFor({ state: "visible" });
      expect(await notice.textContent()).toContain("wyślą się same");
      expect(await term.page.locator("input.amount-input").isEnabled()).toBe(true);
      await term.setOffline(false);
      await notice.waitFor({ state: "detached" });

      term.assertCleanRuntime();
    } finally {
      await dash.close();
      await term.close();
    }
  });
});
