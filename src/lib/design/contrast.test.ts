/**
 * contrast.test.ts (D2) — WCAG contrast math + the muted-on-dark AA choice.
 */
import { describe, expect, it } from "vitest";

import { contrastRatio, meetsAA, relativeLuminance } from "./contrast";

const INK = "#211a12"; // --color-ink (dark surface)
const MUTED_ON_DARK = "#b8a99a"; // --color-muted-on-dark
const INK_SOFT = "#5c5344"; // --color-ink-soft (light-surface muted)

describe("D2 — contrast math", () => {
  it("1. white on black is ~21:1 and passes AA", () => {
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 0);
    expect(meetsAA("#ffffff", "#000000")).toBe(true);
  });

  it("black on white is the same ratio (order-independent)", () => {
    expect(contrastRatio("#000", "#fff")).toBeCloseTo(contrastRatio("#fff", "#000"), 5);
  });

  it("relativeLuminance endpoints", () => {
    expect(relativeLuminance("#000000")).toBeCloseTo(0, 5);
    expect(relativeLuminance("#ffffff")).toBeCloseTo(1, 5);
  });
});

describe("D2 — muted-on-dark passes AA against the ink surface", () => {
  it("2. --color-muted-on-dark meetsAA on --color-ink", () => {
    expect(meetsAA(MUTED_ON_DARK, INK)).toBe(true);
    expect(contrastRatio(MUTED_ON_DARK, INK)).toBeGreaterThanOrEqual(4.5);
  });

  it("proves the old light-surface muted FAILS on dark (why the token exists)", () => {
    expect(meetsAA(INK_SOFT, INK)).toBe(false);
    expect(contrastRatio(INK_SOFT, INK)).toBeLessThan(4.5);
  });
});
