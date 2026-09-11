import { describe, expect, it } from "vitest";
import { defaultMeasureMode, quantityToGrams, UNITS } from "./units";

describe("quantityToGrams (water basis)", () => {
  it("converts the mass + volume units", () => {
    expect(quantityToGrams(5, "g")).toBe(5);
    expect(quantityToGrams(2, "kg")).toBe(2000);
    expect(quantityToGrams(250, "ml")).toBe(250);
    expect(quantityToGrams(1, "l")).toBe(1000);
    expect(quantityToGrams(2, "tsp")).toBe(10);
    expect(quantityToGrams(3, "tbsp")).toBe(45);
    expect(quantityToGrams(0.5, "cup")).toBe(120);
  });

  it("passes raw values through for non-convertible units", () => {
    expect(quantityToGrams(3, "piece")).toBe(3);
    expect(quantityToGrams(62, "pct")).toBe(62);
    expect(quantityToGrams(2, "part")).toBe(2);
  });

  it("falls back to gram for unknown keys", () => {
    expect(quantityToGrams(7, "basket")).toBe(7);
  });

  it("registry invariants: every unit declares a kind; count/ratio are null-converts", () => {
    for (const [key, def] of Object.entries(UNITS)) {
      expect(def.fa.length).toBeGreaterThan(0);
      expect(def.en.length).toBeGreaterThan(0);
      if (def.kind === "count" || def.kind === "ratio") {
        expect(def.toGrams, `${key} must not be mass-convertible`).toBeNull();
      } else {
        expect(def.toGrams, `${key} must convert`).toBeGreaterThan(0);
      }
    }
  });
});

describe("defaultMeasureMode", () => {
  it("bakery / pastry → bakers", () => {
    expect(defaultMeasureMode("bakery")).toBe("bakers");
    expect(defaultMeasureMode("pastry")).toBe("bakers");
  });

  it("cooking / health → standard", () => {
    expect(defaultMeasureMode("cooking")).toBe("standard");
    expect(defaultMeasureMode("health")).toBe("standard");
  });

  it("coffee / cold-bar → ratio", () => {
    expect(defaultMeasureMode("coffee")).toBe("ratio");
    expect(defaultMeasureMode("cold-bar")).toBe("ratio");
  });

  it("unknown vertical falls back to bakers (actual implementation)", () => {
    expect(defaultMeasureMode("pizza")).toBe("bakers");
    expect(defaultMeasureMode("")).toBe("bakers");
  });
});
