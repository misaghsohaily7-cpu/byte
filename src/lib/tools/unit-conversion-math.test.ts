import { describe, expect, it } from "vitest";
import { convertIngredientUnit } from "./unit-conversion-math";

describe("ingredient-aware unit conversion", () => {
  it("converts same-dimension units exactly", () => {
    expect(convertIngredientUnit({ amount: 2, from: "kg", to: "g" })).toMatchObject({ amount: 2000, approximate: false });
    expect(convertIngredientUnit({ amount: 2, from: "cup", to: "ml" })).toMatchObject({ amount: 480, approximate: false });
  });
  it("requires curated facts for mass-volume conversion", () => {
    expect(convertIngredientUnit({ amount: 200, from: "g", to: "cup" })).toBeNull();
    expect(convertIngredientUnit({ amount: 200, from: "g", to: "cup", facts: { cupWeightG: 100 } })).toMatchObject({ amount: 2, approximate: true });
  });
  it("rejects invalid amounts", () => {
    expect(convertIngredientUnit({ amount: -1, from: "g", to: "kg" })).toBeNull();
    expect(convertIngredientUnit({ amount: Number.NaN, from: "g", to: "kg" })).toBeNull();
  });
});
