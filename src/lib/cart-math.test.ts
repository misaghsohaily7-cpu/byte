import { describe, expect, it } from "vitest";
import {
  clampQty,
  formatIranianRials,
  formatToman,
  lineTotal,
  parsePriceRials,
  totalFor,
} from "./cart-math";

describe("parsePriceRials + clampQty", () => {
  it("parses one supported amount in Persian and English without guessing ranges", () => {
    expect(parsePriceRials("۸۵۰٬۰۰۰ تومان", true)).toBe(BigInt(8500000));
    expect(parsePriceRials("850 000 Toman")).toBe(BigInt(8500000));
    expect(parsePriceRials("850,000 IRR")).toBe(BigInt(850000));
    expect(parsePriceRials("850 80 Toman")).toBeNull();
    expect(parsePriceRials("٢٥٠٬٠٠٠", true)).toBe(BigInt(2500000));
    expect(parsePriceRials("۲۵۰٬۰۰۰ تومان تا ۳۰۰٬۰۰۰ تومان", true)).toBeNull();
    expect(parsePriceRials("۱۲.۵۰ تومان", true)).toBeNull();
    expect(parsePriceRials("$12.50")).toBeNull();
    expect(parsePriceRials("تماس بگیرید", true)).toBeNull();
    expect(parsePriceRials("000", true)).toBeNull();
    expect(parsePriceRials(null, true)).toBeNull();

    expect(clampQty(5)).toBe(5);
    expect(clampQty(0)).toBe(1);
    expect(clampQty(-3)).toBe(1);
    expect(clampQty(100)).toBe(99);
    expect(clampQty(2.6)).toBe(3);
    expect(clampQty(Number.NaN)).toBe(1);
  });
});

describe("lineTotal + totalFor — exact BigInt money", () => {
  it("multiplies and sums beyond Number.MAX_SAFE_INTEGER without drift", () => {
    // 12,345,678,901 × 99 = 1,222,222,211,199 — a float would drift here
    expect(lineTotal(BigInt("12345678901"), 99)).toBe(BigInt("1222222211199"));
    // unparseable price contributes 0, the rest still sums exactly
    expect(
      totalFor([
        { unitPrice: BigInt(1200000), qty: 2 },
        { unitPrice: null, qty: 5 },
        { unitPrice: BigInt(350000), qty: 3 },
      ]),
    ).toBe(BigInt(3450000));
    expect(totalFor([])).toBe(BigInt(0));
  });
});

describe("formatToman", () => {
  it("groups ASCII for EN and mirrors the editorial FA convention", () => {
    expect(formatToman(BigInt(0), false)).toBe("0 Toman");
    expect(formatToman(BigInt(850000), false)).toBe("850,000 Toman");
    expect(formatToman(BigInt(850000), true)).toBe("۸۵۰٬۰۰۰ تومان");
    expect(formatToman(BigInt("1222222211199"), true)).toBe("۱٬۲۲۲٬۲۲۲٬۲۱۱٬۱۹۹ تومان");
  });

  it("formats non-whole Toman totals without losing Rial", () => {
    expect(formatIranianRials(BigInt(8500000), true)).toBe("۸۵۰٬۰۰۰ تومان");
    expect(formatIranianRials(BigInt(850001), true)).toBe("۸۵٬۰۰۰ تومان و ۱ ریال");
    expect(formatIranianRials(BigInt(850001), false)).toBe("85,000 Toman + 1 Rial");
  });
});
