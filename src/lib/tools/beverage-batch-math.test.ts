import { describe, expect, it } from "vitest";
import { scaleBeverageBatch } from "./beverage-batch-math";

describe("beverage batch scaling", () => {
  it("scales each ingredient and preserves entered units", () => {
    const result = scaleBeverageBatch({ baseServings: 2, targetServings: 5, ingredients: [{ id: "tea", name: "Tea", amount: 4, unit: "g" }, { id: "water", name: "Water", amount: 500, unit: "ml" }] });
    expect(result?.ingredients.map((row) => [row.scaledAmount, row.unit])).toEqual([[10, "g"], [1250, "ml"]]);
  });
  it("rejects empty or impossible input", () => {
    expect(scaleBeverageBatch({ baseServings: 0, targetServings: 2, ingredients: [] })).toBeNull();
    expect(scaleBeverageBatch({ baseServings: 2, targetServings: 3, ingredients: [{ id: "x", name: "", amount: 1, unit: "g" }] })).toBeNull();
  });

  it("scales by target beverage volume as well as servings", () => {
    const result = scaleBeverageBatch({ basis: "volume", baseVolumeMl: 500, targetVolumeMl: 1250, ingredients: [{ id: "syrup", name: "Syrup", amount: 80, unit: "g" }] });
    expect(result).toMatchObject({ basis: "volume", factor: 2.5, targetVolumeMl: 1250, baseServings: null, targetServings: null });
    expect(result?.ingredients[0]).toMatchObject({ scaledAmount: 200, unit: "g" });
    expect(scaleBeverageBatch({ basis: "volume", baseVolumeMl: 0, targetVolumeMl: 500, ingredients: [{ id: "x", name: "Water", amount: 10, unit: "ml" }] })).toBeNull();
  });
});
