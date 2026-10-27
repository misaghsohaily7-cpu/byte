import { describe, expect, it } from "vitest";
import { calculateCoffeeExtraction } from "./coffee-extraction-math";

describe("coffee extraction yield", () => {
  it("uses beverage mass times measured TDS over dry dose", () => {
    expect(calculateCoffeeExtraction({ coffeeDoseG: 18, beverageG: 270, tdsPercent: 1.4 })).toMatchObject({ dissolvedSolidsG: 3.78, extractionYieldPercent: 21, referenceBand: "within" });
  });
  it("rejects implausible/missing measurement input rather than showing a zero", () => {
    expect(calculateCoffeeExtraction({ coffeeDoseG: 0, beverageG: 270, tdsPercent: 1.4 })).toBeNull();
    expect(calculateCoffeeExtraction({ coffeeDoseG: 18, beverageG: 270, tdsPercent: 0 })).toBeNull();
    expect(calculateCoffeeExtraction({ coffeeDoseG: 18, beverageG: 270, tdsPercent: 15 })).toBeNull();
  });
});
