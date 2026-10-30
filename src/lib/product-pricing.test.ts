import { describe, expect, it } from "vitest";
import { formatProductPrice, parseTomanAmountInput, parseTomanPrice, productPriceRials } from "./product-pricing";

describe("canonical product pricing", () => {
  it("parses only a single explicit whole Toman price from legacy Persian/English labels", () => {
    expect(parseTomanPrice("۸۵۰٬۰۰۰ تومان")).toBe(BigInt(850000));
    expect(parseTomanPrice("850,000 Toman")).toBe(BigInt(850000));
    expect(parseTomanPrice("۴۶۰۰۰۰ تومن")).toBe(BigInt(460000));
    expect(parseTomanPrice("850,000 IRR")).toBeNull();
    expect(parseTomanPrice("تماس بگیرید")).toBeNull();
    expect(parseTomanPrice("۸۵۰٬۰۰۰ تا ۹۰۰٬۰۰۰ تومان")).toBeNull();
    expect(parseTomanPrice("۱۲.۵ تومان")).toBeNull();
  });

  it("accepts numeric admin input without accepting decimals, ranges or zero", () => {
    expect(parseTomanAmountInput("۴۶۰٬۰۰۰")).toBe(BigInt(460000));
    expect(parseTomanAmountInput("460000")).toBe(BigInt(460000));
    expect(parseTomanAmountInput("")).toBeNull();
    expect(parseTomanAmountInput("0")).toBeNull();
    expect(parseTomanAmountInput("12.5")).toBeNull();
    expect(parseTomanAmountInput("10-20")).toBeNull();
  });

  it("generates localized display strings and exact Rial amounts from Toman", () => {
    expect(formatProductPrice(BigInt(460000), true)).toBe("۴۶۰٬۰۰۰ تومان");
    expect(formatProductPrice(BigInt(460000), false)).toBe("4,600,000 IRR");
    expect(productPriceRials(BigInt(460000))).toBe(BigInt(4600000));
    expect(productPriceRials(null)).toBeNull();
  });
});
