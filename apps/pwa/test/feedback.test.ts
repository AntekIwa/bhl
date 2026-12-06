import { afterEach, describe, expect, it, vi } from "vitest";
import { signalResult, VIBRATE_ERROR, VIBRATE_SUCCESS } from "../src/lib/feedback";

describe("signalResult (wibracja i ton wyniku na terminalu)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "vibrate");
  });

  it("akceptacja i odrzucenie mają różne, łatwe do odróżnienia wzory wibracji", () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
    signalResult(true);
    signalResult(false);
    expect(vibrate).toHaveBeenNthCalledWith(1, [...VIBRATE_SUCCESS]);
    expect(vibrate).toHaveBeenNthCalledWith(2, [...VIBRATE_ERROR]);
    const total = (p: readonly number[]) => p.reduce((a, b) => a + b, 0);
    expect(total(VIBRATE_ERROR)).toBeGreaterThan(5 * total(VIBRATE_SUCCESS));
  });

  it("brak Vibration API i Web Audio (np. iOS, test) nie rzuca wyjątku", () => {
    vi.stubGlobal("AudioContext", undefined);
    expect(() => signalResult(true)).not.toThrow();
    expect(() => signalResult(false)).not.toThrow();
  });

  it("błąd Vibration API lub audio nie przerywa obsługi klienta", () => {
    Object.defineProperty(navigator, "vibrate", {
      value: () => {
        throw new Error("brak gestu użytkownika");
      },
      configurable: true,
    });
    vi.stubGlobal(
      "AudioContext",
      class {
        constructor() {
          throw new Error("autoplay zablokowany");
        }
      },
    );
    expect(() => signalResult(false)).not.toThrow();
  });
});
