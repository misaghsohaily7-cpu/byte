/**
 * Locale-aware numeral normalization.
 */
import { describe, expect, it } from "vitest";

import { localizeDigits, toLatinDigits, toPersianDigits } from "./numbers";

describe("toLatinDigits", () => {
  it("converts Persian + Arabic-Indic numerals to Latin", () => {
    expect(toLatinDigits("۴۹")).toBe("49");
    expect(toLatinDigits("۱۴۰۴/۰۶/۱۵")).toBe("1404/06/15");
    expect(toLatinDigits("٤٩")).toBe("49");
    expect(toLatinDigits("0 recipes ۰")).toBe("0 recipes 0");
    expect(toLatinDigits(0)).toBe("0");
  });
});

describe("toPersianDigits", () => {
  it("converts Latin to Persian for FA prose", () => {
    expect(toPersianDigits("49")).toBe("۴۹");
    expect(toPersianDigits(2026)).toBe("۲۰۲۶");
  });
});

describe("locale digit normalization", () => {
  it("uses Persian numerals for Persian UI text and Latin numerals for English UI text", () => {
    expect(localizeDigits("۱۲۳", "fa")).toBe("۱۲۳");
    expect(localizeDigits("۱۲۳", "en")).toBe("123");
    expect(localizeDigits("Recipe 12 · ۳۴", "fa")).toBe("Recipe ۱۲ · ۳۴");
  });
});
