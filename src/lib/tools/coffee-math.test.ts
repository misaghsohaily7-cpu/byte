import { describe, expect, it } from "vitest";
import { calcCoffee } from "./coffee-math";
import { BREW_METHODS } from "./coffee-presets";

const method = (key: string) => {
  const m = BREW_METHODS.find((b) => b.key === key);
  if (!m) throw new Error(`brew method not found: ${key}`);
  return m;
};

describe("calcCoffee", () => {
  it("V60: 18 g coffee @ 1:16 → 288 g water", () => {
    const r = calcCoffee(method("pour_over"), 16, "coffee", 18);
    expect(r.coffeeG).toBe(18);
    expect(r.waterG).toBeCloseTo(288, 6);
    expect(r.ratio).toBe(16);
  });

  it("French press: 300 g water @ 1:15 → 20 g coffee", () => {
    const r = calcCoffee(method("french_press"), 15, "water", 300);
    expect(r.waterG).toBe(300);
    expect(r.coffeeG).toBeCloseTo(20, 6);
    expect(r.ratio).toBe(15);
  });

  it("espresso: 18 g dose @ 1:2 → 36 g beverage output, not brew water", () => {
    const r = calcCoffee(method("espresso"), 2, "coffee", 18);
    expect(r.waterG).toBeNull();
    expect(r.beverageG).toBeCloseTo(36, 6);
    expect(r.coffeeG).toBe(18);
    expect(r.ratio).toBe(2);
  });

  it("espresso water-direction input represents the target output weight", () => {
    const r = calcCoffee(method("espresso"), 2, "water", 36);
    expect(r.beverageG).toBe(36);
    expect(r.coffeeG).toBe(18);
    expect(r.waterG).toBeNull();
  });

  it("handles a 1:2.5 ratio in both directions", () => {
    const fromCoffee = calcCoffee(method("pour_over"), 2.5, "coffee", 100);
    expect(fromCoffee.waterG).toBeCloseTo(250, 6);
    const fromWater = calcCoffee(method("pour_over"), 2.5, "water", 250);
    expect(fromWater.coffeeG).toBeCloseTo(100, 6);
  });

  it("UX1 — the scale factor multiplies BOTH outputs; the ratio holds", () => {
    // V60 18 g @ 1:16 at ×2 → coffee 36, water 576 (the page check)
    const x2 = calcCoffee(method("pour_over"), 16, "coffee", 18, 2);
    expect(x2.coffeeG).toBeCloseTo(36, 6);
    expect(x2.waterG).toBeCloseTo(576, 6);
    expect(x2.ratio).toBe(16);

    const half = calcCoffee(method("pour_over"), 16, "coffee", 18, 0.5);
    expect(half.coffeeG).toBeCloseTo(9, 6);
    expect(half.waterG).toBeCloseTo(144, 6);

    const x175 = calcCoffee(method("pour_over"), 16, "water", 300, 1.75);
    expect(x175.waterG).toBeCloseTo(525, 3); // 300 × 1.75
    expect(x175.coffeeG).toBeCloseTo(32.8125, 3); // 525 / 16
    expect(calcCoffee(method("espresso"), 2, "coffee", 18).coffeeG).toBe(18); // default = 1
  });
});
