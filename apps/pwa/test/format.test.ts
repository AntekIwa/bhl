import { describe, expect, it } from "vitest";
import { ErrorCode, NotImplementedError, ProductCategory } from "@mtarcza/core";
import { ApiError } from "../src/lib/api";
import {
  ERROR_MESSAGES,
  b64UrlRawBytes,
  categoryLabel,
  describeError,
  formatDateTime,
  formatPln,
  formatTime,
  parsePlnToGrosze,
  qrTextRawBytes,
} from "../src/lib/format";

describe("format.ts", () => {
  it("formatPln formatuje grosze do PLN w polskim zapisie", () => {
    expect(formatPln(0)).toBe("0,00 PLN");
    expect(formatPln(99)).toBe("0,99 PLN");
    expect(formatPln(4500)).toBe("45,00 PLN");
    expect(formatPln(30_000)).toBe("300,00 PLN");
    expect(formatPln(123_456)).toBe("1234,56 PLN");
    expect(formatPln(1_234_567).replace(/\u00a0/g, " ")).toBe("12 345,67 PLN");
  });

  it("parsePlnToGrosze akceptuje kropkę i przecinek oraz odrzuca błędne wejścia", () => {
    expect(parsePlnToGrosze("45")).toBe(4500);
    expect(parsePlnToGrosze("45,5")).toBe(4550);
    expect(parsePlnToGrosze("45.50")).toBe(4550);
    expect(parsePlnToGrosze(" 12,05 ")).toBe(1205);
    expect(parsePlnToGrosze("0")).toBe(0);
    expect(parsePlnToGrosze("0.01")).toBe(1);

    expect(parsePlnToGrosze("")).toBeNull();
    expect(parsePlnToGrosze("-5")).toBeNull();
    expect(parsePlnToGrosze("12.345")).toBeNull();
    expect(parsePlnToGrosze("abc")).toBeNull();
    expect(parsePlnToGrosze("12,3.4")).toBeNull();
  });

  it("categoryLabel mapuje wszystkie ProductCategory i wartości nieznane", () => {
    expect(categoryLabel(ProductCategory.CATEGORY_WATER)).toBe("Woda");
    expect(categoryLabel(ProductCategory.CATEGORY_FOOD)).toBe("Żywność");
    expect(categoryLabel(ProductCategory.CATEGORY_MEDICINE)).toBe("Leki");
    expect(categoryLabel(ProductCategory.CATEGORY_PRESCRIPTION)).toBe("e-Recepta");
    expect(categoryLabel(ProductCategory.CATEGORY_UNSPECIFIED)).toBe("Inne");
    expect(categoryLabel(null)).toBe("Inne");
    expect(categoryLabel(undefined)).toBe("Inne");
    expect(categoryLabel(999)).toBe("Inne");
  });

  it("ERROR_MESSAGES definiuje tytuł i wskazówkę dla każdego ErrorCode", () => {
    for (const code of Object.values(ErrorCode)) {
      const msg = ERROR_MESSAGES[code];
      expect(msg, `Brak komunikatu dla ${code}`).toBeDefined();
      expect(msg.title.length).toBeGreaterThan(0);
      expect(msg.hint.length).toBeGreaterThan(0);
    }
  });

  it("describeError zwraca czytelne komunikaty dla NotImplementedError, ApiError i Error", () => {
    expect(describeError(new NotImplementedError("test"))).toContain("@mtarcza/core");
    expect(describeError(new ApiError("raw", 409, ErrorCode.ACTIVE_LEASE_CONFLICT))).toContain(
      ERROR_MESSAGES[ErrorCode.ACTIVE_LEASE_CONFLICT].title,
    );
    expect(describeError(new ApiError("Brak sieci", 0))).toBe("Brak sieci");
    expect(describeError(new Error("boom"))).toBe("boom");
    expect(describeError("tekst")).toBe("tekst");
  });

  it("qrTextRawBytes, b64UrlRawBytes, formatDateTime i formatTime", () => {
    expect(qrTextRawBytes("MT1:" + "A".repeat(400))).toBe(300);
    expect(b64UrlRawBytes(null)).toBe(0);
    expect(b64UrlRawBytes(undefined)).toBe(0);
    expect(b64UrlRawBytes("A".repeat(100))).toBe(75);
    expect(formatDateTime(1_796_500_000).length).toBeGreaterThan(5);
    expect(formatTime(1_796_500_000_000).length).toBeGreaterThan(5);
  });
});
