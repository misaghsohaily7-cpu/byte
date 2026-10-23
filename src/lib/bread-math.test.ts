import { describe, expect, it } from "vitest";
import { computeBreadTotals, type MathRow } from "./bread-math";

const rows: MathRow[] = [
  { key: "flour", ingredientId: "flour", nameFa: "آرد", nameEn: "flour", type: "flour", group: "DRY", bakersPct: 100, isFlour: true, isWater: false, waterFactor: 1 },
  { key: "water", ingredientId: "water", nameFa: "آب", nameEn: "water", type: "water", group: "LIQUIDS", bakersPct: 65, isFlour: false, isWater: true, waterFactor: 1 },
  { key: "salt", ingredientId: "salt", nameFa: "نمک", nameEn: "salt", type: "salt", group: "DRY", bakersPct: 2, isFlour: false, isWater: false, waterFactor: 1 },
];

describe("computeBreadTotals receipt mass", () => {
  it.each([
    [false, { present: false }, 1500],
    [true, { present: true, flourPct: 20, hydrationPct: 100, yeastPct: 2 }, 1500],
  ] as const)("receipt sums to the target (preferment=%s)", (_hasPreferment, preferment, targetG) => {
    const result = computeBreadTotals(rows, preferment, {
      mode: "pieces", pieces: 3, weightPerPieceG: targetG / 3,
    });
    const rowMass = result.receipt.reduce((sum, row) => sum + row.grams, 0);
    const prefermentMass = result.prefermentReceipt.reduce((sum, row) => sum + row.grams, 0);
    expect(rowMass + prefermentMass).toBeCloseTo(targetG, 7);
    expect(result.totalDoughG).toBeCloseTo(targetG, 7);
  });

  it("honors an explicit zero dough-water factor instead of treating it as missing", () => {
    const withZeroFactor: MathRow[] = [
      ...rows.filter((row) => row.key !== "water"),
      { key: "liquid", ingredientId: "liquid", nameFa: "مایع", nameEn: "liquid", type: "liquid", group: "LIQUIDS", bakersPct: 20, isFlour: false, isWater: false, waterFactor: 0 },
    ];
    const result = computeBreadTotals(withZeroFactor, { present: false }, null);
    expect(result.totalHydrationPct).toBe(0);
  });
});
