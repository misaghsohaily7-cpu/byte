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

describe("BYTE public palettes meet text and control contrast", () => {
  it("keeps all light-mode vertical labels at normal-text AA", () => {
    const pairs = [
      ["#211a12", "#f2b72e"], // mustard
      ["#1a1612", "#e8432d"], // pastry / brand
      ["#fffdf6", "#7a4a2b"], // coffee / crust
      ["#1a1612", "#2e9c5c"], // leaf
      ["#fffdf6", "#2d718f"], // drinks
      ["#fffdf6", "#6f6f38"], // olive
      ["#1a1612", "#cb6345"], // cooking
      ["#211a12", "#8bc34a"], // health
    ];
    for (const [foreground, background] of pairs) {
      expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps dark semantic text and essential control frames above their thresholds", () => {
    const darkPanel = "#3d342b";
    for (const foreground of ["#cfc4b4", "#aa9d8b", "#e29a87", "#93bd9d", "#c99a6e", "#b7b56a"]) {
      expect(contrastRatio(foreground, darkPanel)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio("#92816e", darkPanel)).toBeGreaterThanOrEqual(3);
  });

  it("keeps night-mode world badges and their muted panels readable", () => {
    const nightInk = "#29241f";
    const nightText = "#cfc4b4";
    const worldPairs = [
      [nightInk, "#d8aa49"], // mustard
      [nightInk, "#d97964"], // brand
      [nightInk, "#b18b68"], // crust
      [nightInk, "#78a985"], // leaf
      [nightInk, "#75aabd"], // blue
      [nightInk, "#b1aa70"], // olive
      [nightInk, "#d28a70"], // cooking
      [nightInk, "#a6c47d"], // health
    ];
    for (const [foreground, background] of worldPairs) {
      expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
    }

    const mutedPanels = ["#3b3224", "#3c2925", "#382d24", "#27342b", "#26343a", "#343321", "#3a2b25", "#303723"];
    for (const background of mutedPanels) {
      expect(contrastRatio(nightText, background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps focus and breadcrumb indicators visible in both themes", () => {
    const focusPairs = [
      ["#211a12", "#f6f0e1"], // day focus ring on page surface
      ["#cfc4b4", "#29241f"], // night focus ring on page surface
      ["#fffdf6", "#211a12"], // day breadcrumb text
      ["#b8a99a", "#211a12"], // day breadcrumb secondary text
      ["#cfc4b4", "#29241f"], // night breadcrumb text
      ["#aa9d8b", "#29241f"], // night breadcrumb secondary text
    ];
    for (const [foreground, background] of focusPairs) {
      expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(3);
    }
  });
});
