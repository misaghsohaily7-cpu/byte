/**
 * MEGA P3 — engine-math dispatch tests. The engine MUST be a thin dispatch
 * over the PINNED pure libs (dough-math / coffee-math / bread-scaler-math):
 * each test runs the dispatch AND the lib directly and pins both to the
 * historic numbers, so a refactor can never silently move a gram.
 */

import { describe, expect, it } from "vitest";
import { runEngine } from "./engine-math";
import { calcPizza, calcPasta } from "./dough-math";
import { calcCoffee } from "./coffee-math";
import { calcScaled } from "./bread-scaler-math";
import { PASTA_DOUGHS, PIZZA_FAMILIES, pizzaPresetRows } from "./dough-presets";
import { BREW_METHODS } from "./coffee-presets";

const byKey = <T extends { key: string; grams: number }>(rows: T[]) =>
  new Map(rows.map((r) => [r.key, r.grams]));

describe("runEngine — bakers / pizza rows (2 pizzas × 250 g)", () => {
  const variant = PIZZA_FAMILIES.find((f) => f.key === "napoletana")!.variants[0];
  const rows = pizzaPresetRows(variant);

  const outcome = runEngine({ mathKind: "bakers", rows, count: 2, weightG: 250, factor: 1 });
  const direct = calcPizza(variant, 2, 250);

  it("total matches calcPizza (500 g)", () => {
    expect(outcome).not.toBeNull();
    expect(outcome!.type).toBe("grid");
    if (outcome!.type !== "grid") return;
    expect(outcome!.totalG).toBe(direct.totalG);
    expect(outcome!.totalG).toBe(500);
  });

  it("row grams match calcPizza exactly (flour 268.1, water 166.2)", () => {
    if (!outcome || outcome.type !== "grid") throw new Error("no outcome");
    const g = byKey(outcome.rows);
    expect(g.get("flour")).toBeCloseTo(268.0965, 3);
    expect(g.get("water")).toBeCloseTo(166.2198, 3);
    for (const row of direct.rows) {
      expect(g.get(row.key) ?? 0).toBeCloseTo(row.grams, 6);
    }
  });
});

describe("runEngine — bakers / scaler rows (2 × 500 g, 65 % hydration)", () => {
  const scaledRows = [
    { nameFa: "آرد", nameEn: "Bread flour", pct: 100, isFlour: true, isWater: false, unit: "g" },
    { nameFa: "آب", nameEn: "Water", pct: 65, isFlour: false, isWater: true, unit: "g" },
    { nameFa: "نمک", nameEn: "Salt", pct: 2, isFlour: false, isWater: false, unit: "g" },
  ];
  const recipe = {
    slug: "engine",
    titleFa: "تست",
    titleEn: "Test",
    variationNameFa: "کلاسیک",
    variationNameEn: "Classic",
    rows: scaledRows,
  };

  it("dispatch equals calcScaled and reports hydration", () => {
    const outcome = runEngine({
      mathKind: "bakers",
      scaledRows,
      scaled: { titleFa: "تست", titleEn: "Test", variationNameFa: "کلاسیک", variationNameEn: "Classic" },
      count: 2,
      weightG: 500,
      factor: 1,
    });
    expect(outcome).not.toBeNull();
    if (!outcome || outcome.type !== "grid") return;
    const direct = calcScaled(recipe, 500, 2, 1);
    if (!direct) throw new Error("test formula must be scalable");
    expect(outcome.totalG).toBe(direct.totalG);
    expect(outcome.hydration).toBe(65);
    const g = byKey(outcome.rows);
    direct.rows.forEach((r, i) => {
      expect(g.get(direct.rows[i].nameEn) ?? 0).toBeCloseTo(r.grams, 6);
    });
    expect(g.get("Bread flour")).toBeCloseTo(1000 / 1.67, 3);
  });
});

describe("runEngine — flour-ratio (fresh egg pasta, 4 × 100 g flour)", () => {
  it("equals calcPasta: flour 400, egg 224, salt 4, total 628", () => {
    const preset = PASTA_DOUGHS.find((p) => p.key === "fresh_egg")!;
    const outcome = runEngine({ mathKind: "flour-ratio", preset, count: 4, weightG: 100, factor: 1 });
    const direct = calcPasta(preset, 4, 100);
    expect(outcome).not.toBeNull();
    if (!outcome || outcome.type !== "grid") return;
    expect(outcome.totalG).toBeCloseTo(direct.totalG, 6);
    expect(outcome.totalG).toBeCloseTo(628, 6);
    const g = byKey(outcome.rows);
    expect(g.get("flour")).toBeCloseTo(400, 6);
    expect(g.get("egg")).toBeCloseTo(224, 6);
    expect(g.get("salt")).toBeCloseTo(4, 6);
  });
});

describe("runEngine — brew-ratio (V60, 18 g coffee @ 1:16)", () => {
  it("equals calcCoffee: 288 g water, ×2 doubles both", () => {
    const method = BREW_METHODS.find((m) => m.key === "v60") ?? BREW_METHODS[0];
    const outcome = runEngine({
      mathKind: "brew-ratio",
      method,
      ratio: 16,
      direction: "coffee",
      amountG: 18,
      factor: 1,
    });
    expect(outcome).not.toBeNull();
    if (!outcome || outcome.type !== "brew") return;
    const direct = calcCoffee(method, 16, "coffee", 18);
    expect(outcome.coffeeG).toBe(direct.coffeeG);
    expect(outcome.waterG).toBe(direct.waterG);
    expect(outcome.waterG).toBeCloseTo(288, 6);

    const doubled = runEngine({ mathKind: "brew-ratio", method, ratio: 16, direction: "coffee", amountG: 18, factor: 2 });
    if (!doubled || doubled.type !== "brew") throw new Error("no outcome");
    expect(doubled.coffeeG).toBeCloseTo(36, 6);
    expect(doubled.waterG).toBeCloseTo(576, 6);
    expect(doubled.ratio).toBe(16);
  });
});
