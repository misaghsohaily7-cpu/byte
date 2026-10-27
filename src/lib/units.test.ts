import { describe, expect, it } from "vitest";
import { convertQuantity, defaultMeasureMode, toGramsPer, UNITS } from "./units";

describe("unit facts", () => {
  it("only mass units have a grams-per-unit factor", () => {
    expect(toGramsPer("g")).toBe(1);
    expect(toGramsPer("kg")).toBe(1000);
    expect(toGramsPer("ml")).toBeNull();
    expect(toGramsPer("cup")).toBeNull();
    expect(toGramsPer("piece")).toBeNull();
    expect(toGramsPer("basket")).toBeNull();
  });

  it("registry invariants: every unit declares a kind; count/ratio are null-converts", () => {
    for (const [key, def] of Object.entries(UNITS)) {
      expect(def.fa.length).toBeGreaterThan(0);
      expect(def.en.length).toBeGreaterThan(0);
      if (def.kind === "count" || def.kind === "ratio") {
        expect(def.toGrams, `${key} must not be mass-convertible`).toBeNull();
      } else if (def.kind === "mass") {
        expect(def.toGrams, `${key} must convert`).toBeGreaterThan(0);
      } else {
        expect(def.toGrams, `${key} must require food-specific facts`).toBeNull();
      }
    }
  });
});

describe("ingredient-aware conversion", () => {
  it("uses exact mass and volume factors inside each dimension", () => {
    expect(convertQuantity(1, "lb", "g")?.amount).toBe(453.59237);
    expect(convertQuantity(1, "cup_us", "ml")?.amount).toBeCloseTo(236.5882365, 6);
    expect(convertQuantity(1, "cup_metric", "ml")?.amount).toBe(250);
    expect(convertQuantity(1, "dl", "ml")?.amount).toBe(100);
    expect(convertQuantity(1, "cl", "ml")?.amount).toBe(10);
  });

  it("converts mass to a curated cup weight and labels it approximate", () => {
    const result = convertQuantity(200, "g", "cup", { cupWeightG: 125 });
    expect(result?.amount).toBe(1.6);
    expect(result?.approximate).toBe(true);
  });

  it("uses a directly measured BYTE-cup weight instead of generic density", () => {
    expect(convertQuantity(1, "cup", "g", { cupWeightG: 125, densityGperMl: 0.6 })?.amount).toBe(125);
    expect(convertQuantity(125, "g", "cup", { cupWeightG: 125, densityGperMl: 0.6 })?.amount).toBe(1);
  });

  it("does not invent a density for missing mass-volume facts", () => {
    expect(convertQuantity(200, "g", "cup")).toBeNull();
    expect(convertQuantity(1, "cup", "g")).toBeNull();
  });

  it("converts count only when a representative piece weight is curated", () => {
    expect(convertQuantity(2, "piece", "g")).toBeNull();
    expect(convertQuantity(2, "piece", "g", { pieceWeightG: 50 })?.amount).toBe(100);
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

  it("coffee / drinks → ratio", () => {
    expect(defaultMeasureMode("coffee")).toBe("ratio");
    expect(defaultMeasureMode("drinks")).toBe("ratio");
  });

  it("unknown vertical falls back to bakers (actual implementation)", () => {
    expect(defaultMeasureMode("pizza")).toBe("bakers");
    expect(defaultMeasureMode("")).toBe("bakers");
  });
});
