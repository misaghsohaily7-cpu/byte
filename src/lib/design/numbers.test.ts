/**
 * Locale-aware numeral normalization.
 */
import { describe, expect, it } from "vitest";

import { localizeDigits, toLatinDigits, toPersianDigits } from "./numbers";
import { localizeOutsideUrls } from "@/components/system/locale-digit-localizer";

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

  it("preserves mixed Latin identifiers, handles, and URLs while localizing UI numbers", () => {
    expect(localizeOutsideUrls("iran2ube", "fa")).toBe("iran2ube");
    expect(localizeOutsideUrls("دم‌آوری با V60 و H2O", "fa")).toBe("دم‌آوری با V60 و H2O");
    expect(localizeOutsideUrls("@chefbanoo1 · byte.food/01", "fa")).toBe("@chefbanoo1 · byte.food/01");
    expect(localizeOutsideUrls("BYTE.FOOD / 01 · 49 گرم", "fa")).toBe("BYTE.FOOD / ۰۱ · ۴۹ گرم");
    expect(localizeOutsideUrls("۰۱ VAR · READY / BYTE.FOOD / ۰۱", "en")).toBe("01 VAR · READY / BYTE.FOOD / 01");
  });
});
