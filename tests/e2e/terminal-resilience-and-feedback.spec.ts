// E2E Suite 3: odporność i obsługa w kolejce (docs/POPRAWKI.md).
//   - Automatyczna synchronizacja terminala, gdy przeglądarka jest „online”, ale Centrala nie odpowiada:
//     ciche „ponowię” bez czerwonego paska, kasjer obsługuje dalej, ponowienie po ≤ 30 s, zero duplikatów.
//   - Blokada wygaszania ekranu (Screen Wake Lock) tylko na ekranach QR i skanera.
//   - Wibracja przy wyniku transakcji: krótka przy akceptacji, długa przy odrzuceniu.
// Headless Chromium nie ma ekranu ani silnika wibracji: podmieniamy oba API licznikami i sprawdzamy,
// KIEDY aplikacja o nie prosi.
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

interface DeviceProbe {
  wakeRequests: number;
  wakeActive: number;
  vibrations: number[][];
}

/** Wstrzykiwane do strony przed jej skryptami: liczniki Wake Lock i Vibration API. */
function installDeviceProbe(): void {
  const probe = { wakeRequests: 0, wakeActive: 0, vibrations: [] as number[][] };
  (window as unknown as { __probe: typeof probe }).__probe = probe;
  Object.defineProperty(navigator, "wakeLock", {
    configurable: true,
    value: {
      request: async () => {
        probe.wakeRequests++;
        probe.wakeActive++;
        const sentinel = {
          released: false,
          release: async () => {
            if (sentinel.released) return;
            sentinel.released = true;
            probe.wakeActive--;
          },
        };
        return sentinel;
      },
    },
  });
  Object.defineProperty(navigator, "vibrate", {
    configurable: true,
    value: (pattern: number | number[]) => {
      probe.vibrations.push(Array.isArray(pattern) ? [...pattern] : [pattern]);
      return true;
    },
  });
}

async function createProbedPhone(name: string): Promise<SimulatedPhone> {
  const phone = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, name);
  await phone.context.addInitScript(installDeviceProbe);
  return phone;
}

const probe = (phone: SimulatedPhone): Promise<DeviceProbe> =>
  phone.page.evaluate(() => ({ ...(window as unknown as { __probe: DeviceProbe }).__probe }));

async function unsyncedCount(term: SimulatedPhone): Promise<number> {
  const label = term.page.locator(".stat-label", { hasText: "do synchronizacji" });
  return Number(await label.locator("xpath=preceding-sibling::*[1]").textContent());
}

async function settledTxCount(merchantId: number): Promise<number> {
  const res = await fetch(`${runtime.apiUrl}/api/dashboard/telemetry`, {
    headers: { authorization: `Bearer ${runtime.staffToken}` },
  });
  const body = (await res.json()) as { settlements: { merchantId: number; txCount: number }[] };
  return body.settlements.find((s) => s.merchantId === merchantId)?.txCount ?? 0;
}

describe("E2E: odporność terminala i obsługa w kolejce (auto-sync z ponowieniem, Wake Lock, wibracja)", () => {
  it("1. Centrala nieosiągalna mimo „online”: ciche ponowienie, kasjer obsługuje dalej, zero duplikatów", async () => {
    const dash = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "Dash", { desktop: true });
    const term = await createProbedPhone("Term_Retry");
    const client = await createProbedPhone("Client_Retry");
    try {
      await dash.openRole("dashboard");
      await dash.loginStaff(runtime.staffToken);
      const code = await dash.issueActivationCodeFromDashboard(2);

      await term.openRole("terminal");
      await term.activateTerminal(2, code);
      await client.openRole("client");
      await client.selectClientProfile("client3");
      await client.issueClientCertificateOnline();

      // Sieć jest, ale każda wysyłka do Centrali kończy się błędem (np. zapchana sieć komórkowa).
      term.allowExpectedConsoleError(/net::ERR_FAILED|Failed to fetch|status of 5\d\d/i);
      await term.page.route("**/api/sync", (route) => route.abort("failed"));

      const qr1 = await term.createTerminalSaleQr("12", "Woda");
      const qr2 = await client.clientPayForQr1(qr1.text, { amountContains: "12,00" });
      await client.clientFinishQrView();
      expect((await term.terminalAcceptQr2(qr2.text)).kind).toBe("success");
      await term.terminalNextCustomer();

      await term.page.getByText(/nieudana, ponowię/).waitFor({ state: "visible", timeout: 10_000 });
      expect(await term.page.locator(".banner-error").count(), "automat nie pokazuje czerwonego paska").toBe(0);
      expect(await term.page.locator("input.amount-input").isEnabled(), "kasjer może obsłużyć kolejnego klienta").toBe(
        true,
      );
      expect(await unsyncedCount(term)).toBe(1);
      expect(await settledTxCount(2)).toBe(0);

      // Centrala wraca: ponowienie (co 30 s) wysyła paragon bez klikania.
      await term.page.unroute("**/api/sync");
      await term.page.getByText(/^Zsynchronizowano automatycznie o/).waitFor({ state: "visible", timeout: 40_000 });
      expect(await unsyncedCount(term)).toBe(0);
      expect(await settledTxCount(2)).toBe(1);

      // Po wysyłce nie ma czego synchronizować: automat ucicha, ręczny przycisk jest nieaktywny.
      expect(await term.page.locator("button:has-text('Synchronizuj z Centralą')").isDisabled()).toBe(true);
      await term.page.waitForTimeout(3_000);
      expect(await settledTxCount(2), "brak duplikatów w Centrali").toBe(1);

      term.assertCleanRuntime();
      client.assertCleanRuntime();
    } finally {
      await dash.close();
      await term.close();
      await client.close();
    }
  });

  it("2. Ekran nie gaśnie tylko przy kodzie QR i skanerze; wynik na terminalu sygnalizowany wibracją", async () => {
    const dash = await SimulatedPhone.create(runtime.browser, runtime.baseUrl, "Dash2", { desktop: true });
    const term = await createProbedPhone("Term_Feedback");
    const client = await createProbedPhone("Client_Feedback");
    try {
      await dash.openRole("dashboard");
      await dash.loginStaff(runtime.staffToken);
      const code = await dash.issueActivationCodeFromDashboard(3);

      await term.openRole("terminal");
      await term.activateTerminal(3, code);
      await client.openRole("client");
      await client.selectClientProfile("client1");
      await client.issueClientCertificateOnline();

      // Ekran główny: bez blokady (oszczędzanie baterii).
      expect((await probe(client)).wakeActive).toBe(0);
      expect((await probe(term)).wakeActive).toBe(0);

      // Terminal pokazuje QR #1: blokada aktywna.
      const qr1 = await term.createTerminalSaleQr("9", "Żywność");
      expect((await probe(term)).wakeActive).toBe(1);

      // Klient otwiera skaner i wychodzi z niego: blokada włączona, potem zwolniona.
      await client.page.locator("button.btn-pay").click();
      await client.page.locator(".qr-scanner").waitFor({ state: "visible" });
      expect((await probe(client)).wakeActive).toBe(1);
      await client.page.getByRole("button", { name: "Wróć" }).click();
      await client.page.locator("button.btn-pay").waitFor({ state: "visible" });
      expect((await probe(client)).wakeActive).toBe(0);

      // Klient pokazuje QR #2: blokada aktywna; po „Gotowe” zwolniona.
      const qr2 = await client.clientPayForQr1(qr1.text, { amountContains: "9,00" });
      expect((await probe(client)).wakeActive).toBe(1);
      await client.clientFinishQrView();
      expect((await probe(client)).wakeActive).toBe(0);

      // Akceptacja: ekran wyniku bez blokady, jeden krótki impuls wibracji.
      expect((await term.terminalAcceptQr2(qr2.text)).kind).toBe("success");
      let t = await probe(term);
      expect(t.wakeActive).toBe(0);
      expect(t.vibrations).toHaveLength(1);
      const success = t.vibrations[0]!;
      await term.terminalNextCustomer();

      // Odrzucenie: stary kod klienta do nowej transakcji -> błąd i długi wzór wibracji.
      await term.createTerminalSaleQr("4", "Woda");
      expect((await term.terminalAcceptQr2(qr2.text)).kind).toBe("error");
      t = await probe(term);
      expect(t.vibrations).toHaveLength(2);
      const error = t.vibrations[1]!;
      const total = (p: number[]) => p.reduce((a, b) => a + b, 0);
      expect(error.length).toBeGreaterThan(success.length);
      expect(total(error)).toBeGreaterThan(total(success));

      term.assertCleanRuntime();
      client.assertCleanRuntime();
    } finally {
      await dash.close();
      await term.close();
      await client.close();
    }
  });
});
