/**
 * apply-usda.test.ts — ONT3b decision contract (no network, no DB).
 *
 * The apply rules are imported from the script itself (one implementation),
 * the same pattern as registry-seed.test.ts and usda.test.ts. What matters
 * here is the DECISION, not the write: which NULL rows get filled, from
 * where, and which stay NULL for a human.
 */
import { describe, expect, it } from "vitest";
import {
  NUTRITION_SOURCE_MANUAL,
  NUTRITION_SOURCE_USDA,
  OVERRIDES,
  panelOf,
  resolveApplication,
} from "../../../prisma/apply-usda-nutrition.mjs";

describe("ONT3b — panelOf maps the source panel to DB columns", () => {
  it("maps the five keys to the Ingredient nutrition columns", () => {
    expect(panelOf({ kcal: 361, protein: 11.98, carbs: 72.53, fat: 1.66, fiber: 2.4 })).toEqual({
      caloriesPer100g: 361,
      proteinPer100g: 11.98,
      carbsPer100g: 72.53,
      fatPer100g: 1.66,
      fiberPer100g: 2.4,
    });
  });
  it("a partial panel keeps absent nutrients NULL — never 0 (G1)", () => {
    expect(panelOf({ kcal: 399, protein: 0, carbs: 99.8 })).toEqual({
      caloriesPer100g: 399,
      proteinPer100g: 0, // an explicit source 0 IS a value
      carbsPer100g: 99.8,
      fatPer100g: null, // absent → unknown
      fiberPer100g: null,
    });
  });
  it("a missing/empty panel is all-null", () => {
    expect(panelOf(undefined)).toEqual({
      caloriesPer100g: null,
      proteinPer100g: null,
      carbsPer100g: null,
      fatPer100g: null,
      fiberPer100g: null,
    });
  });
});

describe("ONT3b — resolveApplication: override > candidate > review", () => {
  it("OVERRIDES win over any candidate (the USDA match was provably wrong)", () => {
    const badCandidate = {
      slug: "water",
      matchQuality: "close",
      fdcId: 169301,
      nutrientsPer100: { kcal: 19, protein: 2.6, carbs: 3.13, fat: 0.2, fiber: 2.1 },
    };
    const d = resolveApplication({ id: "water" }, badCandidate);
    expect(d.apply).toBe(true);
    expect(d.source).toBe(NUTRITION_SOURCE_MANUAL);
    expect(d.panel!.caloriesPer100g).toBe(0);
    expect(d.panel!.proteinPer100g).toBe(0);
  });
  it("an exact candidate applies at its source label", () => {
    const d = resolveApplication({ id: "honey" }, {
      slug: "honey",
      matchQuality: "exact",
      fdcId: 169640,
      nutrientsPer100: { kcal: 304, protein: 0.3, carbs: 82, fat: 0, fiber: 0.2 },
    });
    expect(d.apply).toBe(true);
    expect(d.source).toBe(NUTRITION_SOURCE_USDA);
    expect(d.panel!.caloriesPer100g).toBe(304);
  });
  it("an unreviewed close candidate stays in the review queue", () => {
    const d = resolveApplication({ id: "bread-flour" }, {
      slug: "bread-flour",
      matchQuality: "close",
      fdcId: 168913,
      nutrientsPer100: { kcal: 361, protein: 11.98, carbs: 72.53, fat: 1.66, fiber: 2.4 },
    });
    expect(d.apply).toBe(false);
    expect(d.reason).toContain("close");
  });
  it("a curator-reviewed close candidate applies with its USDA data type", () => {
    const d = resolveApplication({ id: "farina-00" }, {
      slug: "farina-00",
      matchQuality: "close",
      reviewed: true,
      dataType: "Foundation",
      fdcId: 2003586,
      nutrientsPer100: { kcal: 365.610744, protein: 11.4, carbs: 74.4462, fat: 1.52, fiber: 2.656 },
    });
    expect(d.apply).toBe(true);
    expect(d.source).toBe("usda-foundation");
    expect(d.panel!.caloriesPer100g).toBe(365.610744);
  });
  it("a none-quality candidate is NOT applied — it goes to manual review", () => {
    const d = resolveApplication({ id: "doogh" }, {
      slug: "doogh",
      matchQuality: "none",
      fdcId: null,
      nutrientsPer100: { kcal: null, protein: null, carbs: null, fat: null, fiber: null },
    });
    expect(d.apply).toBe(false);
    expect(d.reason).toContain("none");
  });
  it("no staged candidate → manual review, never an invention", () => {
    const d = resolveApplication({ id: "some-persian-herb" }, undefined);
    expect(d.apply).toBe(false);
    expect(d.panel).toBe(null);
    expect(d.reason).toContain("no candidate");
  });
  it("the override panel is explicit zeros (G1: a source 0 is data)", () => {
    expect(Object.keys(OVERRIDES).sort()).toEqual(["sea-salt", "water"]);
    for (const v of Object.values(OVERRIDES)) {
      expect(Object.values(v)).toEqual([0, 0, 0, 0, 0]);
    }
  });
});
