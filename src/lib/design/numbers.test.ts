/**
 * numbers.test.ts (D2) — numeral normalization (EN/mono = Latin).
 */
import { describe, expect, it } from "vitest";

import { toLatinDigits, toPersianDigits } from "./numbers";

describe("D2 — toLatinDigits", () => {
  it("converts Persian + Arabic-Indic numerals to Latin", () => {
    expect(toLatinDigits("۴۹")).toBe("49");
    expect(toLatinDigits("۱۴۰۴/۰۶/۱۵")).toBe("1404/06/15");
    expect(toLatinDigits("٤٩")).toBe("49");
    expect(toLatinDigits("0 recipes ۰")).toBe("0 recipes 0");
    expect(toLatinDigits(0)).toBe("0");
  });
});

describe("D2 — toPersianDigits", () => {
  it("converts Latin to Persian for FA prose", () => {
    expect(toPersianDigits("49")).toBe("۴۹");
    expect(toPersianDigits(2026)).toBe("۲۰۲۶");
  });
});
