import { describe, expect, it } from "vitest";
import { calculateIngredientYield } from "./ingredient-yield-math";

describe("ingredient yield", () => {
  it("calculates usable mass from a user-entered loss", () => {
    expect(calculateIngredientYield({ startG: 1000, mode: "loss", lossPercent: 20 })).toMatchObject({ usableG: 800, lostG: 200, lossPercent: 20 });
  });
  it("calculates the implied loss from a final mass", () => {
    expect(calculateIngredientYield({ startG: 1000, mode: "target", usableG: 750 })).toMatchObject({ lossPercent: 25, lostG: 250 });
  });
  it("rejects impossible or missing values", () => {
    expect(calculateIngredientYield({ startG: 100, mode: "target", usableG: 101 })).toBeNull();
    expect(calculateIngredientYield({ startG: 100, mode: "loss", lossPercent: 100 })).toBeNull();
  });
});
