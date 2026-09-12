import { describe, expect, it } from "vitest";
import {
  calcPasta,
  calcPizza,
  formatWeight,
  gramsToOz,
  ozToGrams,
} from "./dough-math";
import { PASTA_DOUGHS, PIZZA_FAMILIES, type PizzaFormulaRow } from "./dough-presets";

const napoletana = PIZZA_FAMILIES.find((f) => f.key === "napoletana")!.variants[0];
const freshEgg = PASTA_DOUGHS.find((p) => p.key === "fresh_egg")!;

describe("calcPizza — preset path (napoletana)", () => {
  /* napoletana: water 62 + yeast 0.5 + malt 2 + salt 2 + oil 0 + starter 20
     → totalPercent = 186.5; flour = 500 / 1.865 = 268.0965… */
  const result = calcPizza(napoletana, 2, 250);

  it("yields the documented total weight and baker's %", () => {
    expect(result.totalG).toBe(500);
    const sum = result.rows.reduce((s, r) => s + (r.pct ?? 0), 0);
    expect(sum).toBe(186.5);
  });

  it("computes flour / water / starter grams to ±0.001", () => {
    const byKey = new Map(result.rows.map((r) => [r.key, r.grams]));
    expect(byKey.get("flour")).toBeCloseTo(268.0965, 3);
    expect(byKey.get("water")).toBeCloseTo(166.2198, 3);
    expect(byKey.get("starter")).toBeCloseTo(53.6193, 3);
  });

  it("keeps the historic row order (flour first, 7 classic keys)", () => {
    expect(result.rows.map((r) => r.key)).toEqual([
      "flour", "water", "yeast", "malt", "salt", "oil", "starter",
    ]);
  });
});

describe("calcPizza — generic rows path (S1)", () => {
  const rows: PizzaFormulaRow[] = [
    { key: "flour", pct: 100, isFlour: true },
    { key: "water", pct: 62 },
    { key: "salt", pct: 2.5 },
    { key: "starter", pct: 20 },
    { key: "malt", pct: 2 },
  ];

  it("Σ pct = 186.5 and the flour row absorbs the whole divisor", () => {
    const result = calcPizza({ key: "synthetic", rows }, 2, 250);
    const sum = result.rows.reduce((s, r) => s + (r.pct ?? 0), 0);
    expect(sum).toBeCloseTo(186.5, 6);
    const flour = result.rows.find((r) => r.key === "flour");
    expect(flour?.grams).toBeCloseTo(500 / 1.865, 3);
  });

  it("keeps every row — extras included — with grams ∝ pct", () => {
    const withExtras: PizzaFormulaRow[] = [
      ...rows,
      { key: "milk", pct: 5, nameFa: "شیر", nameEn: "Milk" },
    ];
    const result = calcPizza({ key: "with_milk", rows: withExtras }, 1, 250);
    const milk = result.rows.find((r) => r.key === "milk");
    const flour = result.rows.find((r) => r.key === "flour");
    expect(milk).toBeDefined();
    expect(milk?.nameEn).toBe("Milk");
    // milk/flour gram ratio must equal pct ratio (5/100)
    expect((milk!.grams / flour!.grams) * 100).toBeCloseTo(5, 6);
  });
});

describe("calcPasta — fresh egg", () => {
  /* fresh_egg ratios: egg 0.56, salt 0.01 → 4 servings × 100 g flour */
  const result = calcPasta(freshEgg, 4, 100);

  it("yields flour 400, egg 224, salt 4, total 628", () => {
    const byKey = new Map(result.rows.map((r) => [r.key, r.grams]));
    expect(byKey.get("flour")).toBe(400);
    expect(byKey.get("egg")).toBeCloseTo(224, 6);
    expect(byKey.get("salt")).toBeCloseTo(4, 6);
    expect(result.totalG).toBeCloseTo(628, 6);
  });

  it("carries flour ratios through the rows", () => {
    const egg = result.rows.find((r) => r.key === "egg");
    expect(egg?.ratio).toBe(0.56);
  });
});

describe("unit conversions", () => {
  it("gramsToOz(250) = 8.8185 ±0.0001", () => {
    expect(gramsToOz(250)).toBeCloseTo(8.8185, 4);
  });

  it("oz → g → oz round-trips within ±0.01", () => {
    for (const oz of [1, 8.5, 16, 40.25]) {
      const back = gramsToOz(ozToGrams(oz));
      expect(Math.abs(back - oz)).toBeLessThanOrEqual(0.01);
    }
  });
});

describe("UX1 — optional scale factor (calcPizza / calcPasta)", () => {
  it("0.5 halves, 2 doubles, 1.75 stays exact (±0.001)", () => {
    const base = calcPizza(napoletana, 2, 250);

    for (const [f, expectTotal] of [
      [0.5, 250],
      [2, 1000],
      [1.75, 875],
    ] as const) {
      const scaled = calcPizza(napoletana, 2, 250, f);
      expect(scaled.totalG).toBeCloseTo(expectTotal, 6);
      scaled.rows.forEach((r, i) => {
        expect(r.grams).toBeCloseTo(base.rows[i].grams * f, 3);
      });
      // the default (no factor) must equal factor 1 exactly
      expect(calcPizza(napoletana, 2, 250).totalG).toBe(base.totalG);
    }

    // flour identity at ×2: 500/1.865 doubled → 536.193 ±0.001
    expect(
      calcPizza(napoletana, 2, 250, 2).rows.find((r) => r.key === "flour")!.grams,
    ).toBeCloseTo(536.193, 3);

    // pasta follows too — fresh_egg ×2 = the doubled batch
    const pasta = calcPasta(freshEgg, 4, 100, 2);
    expect(pasta.totalG).toBeCloseTo(1256, 6);
    expect(pasta.rows.find((r) => r.key === "flour")!.grams).toBeCloseTo(800, 6);
    // and ×1.75 exact
    expect(calcPasta(freshEgg, 4, 100, 1.75).totalG).toBeCloseTo(1099, 3);
  });
});

describe("formatWeight", () => {
  it("formats the documented cases", () => {
    expect(formatWeight(1250)).toBe("1.25 kg");
    expect(formatWeight(268.0965)).toBe("268.1 g");
    expect(formatWeight(0)).toBe("0.0 g");
  });
});
