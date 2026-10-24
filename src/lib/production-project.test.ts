import { describe, expect, it } from "vitest";
import { ProductionProjectSchema, summarizeProductionScenario } from "./production-project";

const scenario = {
  id: "s1",
  name: "Base",
  outputCount: 10,
  ingredients: [
    { id: "i1", name: "Flour", grams: 1000, pricePerKgToman: 120_000 },
    { id: "i2", name: "Salt", grams: 20, pricePerKgToman: 40_000 },
  ],
};

describe("BYTE Pro production project", () => {
  it("accepts up to three named production scenarios", () => {
    expect(ProductionProjectSchema.safeParse({ title: "Bread", scenarios: [scenario, { ...scenario, id: "s2" }, { ...scenario, id: "s3" }] }).success).toBe(true);
    expect(ProductionProjectSchema.safeParse({ title: "Bread", scenarios: [scenario, scenario, scenario, { ...scenario, id: "s4" }] }).success).toBe(false);
  });

  it("calculates batch and per-output material cost from entered Toman prices", () => {
    expect(summarizeProductionScenario(scenario)).toEqual({
      knownCostToman: 120_800,
      isComplete: true,
      missingPrices: [],
      costPerOutputToman: 12_080,
    });
  });

  it("marks missing prices and withholds a misleading per-output total", () => {
    const result = summarizeProductionScenario({
      ...scenario,
      ingredients: [...scenario.ingredients, { id: "i3", name: "Yeast", grams: 5, pricePerKgToman: null }],
    });
    expect(result.knownCostToman).toBe(120_800);
    expect(result.isComplete).toBe(false);
    expect(result.missingPrices).toEqual(["Yeast"]);
    expect(result.costPerOutputToman).toBeNull();
  });
});
