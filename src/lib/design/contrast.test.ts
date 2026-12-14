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
      ["#1a1612", "#e07030"], // cooking (paprika orange)
      ["#1a1612", "#7ca842"], // health (matcha green)
    ];
    for (const [foreground, background] of pairs) {
      expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps dark semantic text and essential control frames above their thresholds", () => {
    const darkPanel = "#3d342b";
    for (const foreground of ["#efe6d8", "#b4a694", "#f37d66", "#6ec98e", "#d4a072", "#c2bf72"]) {
      expect(contrastRatio(foreground, darkPanel)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio("#92816e", darkPanel)).toBeGreaterThanOrEqual(3);
  });

  it("keeps night-mode world badges and their muted panels readable", () => {
    const nightInk = "#1a1612";
    const nightPaper = "#fffdf6";
    const nightText = "#efe6d8";
    const worldPairs = [
      [nightInk, "#e3ad36"], // mustard
      [nightPaper, "#c93b26"], // brand / pastry
      [nightPaper, "#875231"], // crust / coffee
      [nightPaper, "#247a4b"], // leaf
      [nightPaper, "#286e8f"], // blue / drinks
      [nightPaper, "#676930"], // olive
      [nightInk, "#e47838"], // cooking
      [nightInk, "#86b548"], // health
    ];
    for (const [foreground, background] of worldPairs) {
      expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
    }

    const mutedPanels = ["#3b3224", "#3c2925", "#382d24", "#27342b", "#26343a", "#343321", "#3d2b20", "#303723"];
    for (const background of mutedPanels) {
      expect(contrastRatio(nightText, background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps focus and breadcrumb indicators visible in both themes", () => {
    const focusPairs = [
      ["#211a12", "#f6f0e1"], // day focus ring on page surface
      ["#efe6d8", "#29241f"], // night focus ring on page surface
      ["#fffdf6", "#211a12"], // day breadcrumb text
      ["#b8a99a", "#211a12"], // day breadcrumb secondary text
      ["#efe6d8", "#29241f"], // night breadcrumb text
      ["#b4a694", "#29241f"], // night breadcrumb secondary text
    ];
    for (const [foreground, background] of focusPairs) {
      expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(3);
    }
  });

  it("keeps updated light white-canvas/cream-card palette and vertical worlds at WCAG AA", () => {
    const surfaces = ["#ffffff", "#fcf6eb", "#f5ebd9"];
    for (const bg of surfaces) {
      expect(contrastRatio("#2a1d14", bg)).toBeGreaterThanOrEqual(4.5); // --color-ink
      expect(contrastRatio("#5c493a", bg)).toBeGreaterThanOrEqual(4.5); // --color-ink-soft
      expect(contrastRatio("#c22a0c", bg)).toBeGreaterThanOrEqual(4.5); // --color-brand-deep
      expect(contrastRatio("#147838", bg)).toBeGreaterThanOrEqual(4.5); // --color-leaf-deep
      expect(contrastRatio("#7a5a42", bg)).toBeGreaterThanOrEqual(3); // --color-frame UI border
    }
    expect(contrastRatio("#241810", "#f5b301")).toBeGreaterThanOrEqual(4.5); // mustard
    expect(contrastRatio("#1a1612", "#eb4a27")).toBeGreaterThanOrEqual(4.5); // brand
    expect(contrastRatio("#1a1612", "#22a853")).toBeGreaterThanOrEqual(4.5); // leaf
    expect(contrastRatio("#8a7867", "#28231e")).toBeGreaterThanOrEqual(3); // dark-mode frame

    const lightWorldPairs = [
      ["#1c140d", "#e89b00"], // mustard
      ["#ffffff", "#d41945"], // brand
      ["#ffffff", "#8a4412"], // crust
      ["#ffffff", "#157a3b"], // leaf
      ["#ffffff", "#0f766e"], // blue
      ["#ffffff", "#5d7613"], // olive
      ["#ffffff", "#c84200"], // cooking
      ["#ffffff", "#157a3b"], // health
    ];
    for (const [foreground, background] of lightWorldPairs) {
      expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
