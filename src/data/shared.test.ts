import { describe, expect, it } from "vitest";
import { resolveVerticalName } from "./shared";

describe("bilingual vertical labels", () => {
  it("provides Persian and English names when a legacy row has only English", () => {
    expect(resolveVerticalName("bakery", "", "BAKERY", "fa")).toBe("نان");
    expect(resolveVerticalName("cooking", "", "COOKING", "fa")).toBe("آشپزی");
    expect(resolveVerticalName("bakery", "نان", "", "en")).toBe("Bakery");
    expect(resolveVerticalName("cooking", "آشپزی", "", "en")).toBe("Cooking");
  });

  it("preserves translated database labels and falls back for unknown worlds", () => {
    expect(resolveVerticalName("bakery", "نان‌پزی", "BAKERY", "fa")).toBe("نان‌پزی");
    expect(resolveVerticalName("custom", "", "Custom World", "fa")).toBe("Custom World");
    expect(resolveVerticalName("custom", "", "", "en")).toBe("custom");
  });
});
