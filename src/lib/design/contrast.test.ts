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
    for (const foreground of ["#f3eadc", "#bcb09f", "#ff8c5a", "#5ed68e", "#e3a66f", "#c5d664"]) {
      expect(contrastRatio(foreground, darkPanel)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio("#92816e", darkPanel)).toBeGreaterThanOrEqual(3);
    for (const bg of ["#1c1814", "#211c17", "#27221c"]) {
      expect(contrastRatio("#7d6d5d", bg)).toBeGreaterThanOrEqual(3); // --color-frame dark UI border
    }
  });

  it("keeps night-mode world badges and their muted panels readable", () => {
    const nightInk = "#1a1612";
    const nightPaper = "#fffdf6";
    const nightText = "#f3eadc";
    const worldPairs = [
      [nightInk, "#f0b429"], // mustard
      [nightPaper, "#cf385a"], // brand / pastry
      [nightPaper, "#9c5728"], // crust / coffee
      [nightPaper, "#1d854b"], // leaf
      [nightPaper, "#14827d"], // blue / drinks
      [nightPaper, "#647a1c"], // olive
      [nightInk, "#eb7b38"], // cooking
      [nightInk, "#7ec242"], // health
    ];
    for (const [foreground, background] of worldPairs) {
      expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
    }

    const mutedPanels = ["#3a3020", "#3c262d", "#382b22", "#23362a", "#1d3434", "#313620", "#3e2a1e", "#2d3822"];
    for (const background of mutedPanels) {
      expect(contrastRatio(nightText, background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps focus and breadcrumb indicators visible in both themes", () => {
    const focusPairs = [
      ["#261a12", "#fff9ef"], // day focus ring on page surface
      ["#f3eadc", "#29241f"], // night focus ring on page surface
      ["#fffdf6", "#211a12"], // day breadcrumb text
      ["#b8a99a", "#211a12"], // day breadcrumb secondary text
      ["#f3eadc", "#29241f"], // night breadcrumb text
      ["#bcb09f", "#29241f"], // night breadcrumb secondary text
    ];
    for (const [foreground, background] of focusPairs) {
      expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(3);
    }
  });

  it("keeps updated light white-canvas/cream-card palette and vertical worlds at WCAG AA", () => {
    const surfaces = ["#ffffff", "#fff9ef", "#f8eedb"];
    for (const bg of surfaces) {
      expect(contrastRatio("#261a12", bg)).toBeGreaterThanOrEqual(4.5); // --color-ink
      expect(contrastRatio("#594638", bg)).toBeGreaterThanOrEqual(4.5); // --color-ink-soft
      expect(contrastRatio("#a6330c", bg)).toBeGreaterThanOrEqual(4.5); // --color-brand-deep
      expect(contrastRatio("#126d3a", bg)).toBeGreaterThanOrEqual(4.5); // --color-leaf-deep
      expect(contrastRatio("#9c4b14", bg)).toBeGreaterThanOrEqual(4.5); // --color-crust
      expect(contrastRatio("#527410", bg)).toBeGreaterThanOrEqual(4.5); // --color-olive
      expect(contrastRatio("#a65319", bg)).toBeGreaterThanOrEqual(4.5); // --color-bronze
      expect(contrastRatio("#957c66", bg)).toBeGreaterThanOrEqual(3); // --color-frame UI border
    }
    expect(contrastRatio("#22160e", "#f7b519")).toBeGreaterThanOrEqual(4.5); // mustard
    expect(contrastRatio("#22160e", "#ffca3a")).toBeGreaterThanOrEqual(4.5); // amber
    expect(contrastRatio("#fff9ef", "#c84617")).toBeGreaterThanOrEqual(4.5); // brand
    expect(contrastRatio("#fff9ef", "#188246")).toBeGreaterThanOrEqual(4.5); // leaf
    expect(contrastRatio("#fffdf6", "#bd4214")).toBeGreaterThanOrEqual(4.5); // dark CTA rest
    expect(contrastRatio("#fffdf6", "#c94716")).toBeGreaterThanOrEqual(4.5); // dark CTA hover
    expect(contrastRatio("#8d7b69", "#27221c")).toBeGreaterThanOrEqual(3); // dark-mode frame

    const lightWorldPairs = [
      ["#1c140d", "#f0a90c"], // mustard
      ["#ffffff", "#c93152"], // brand
      ["#ffffff", "#9c4b14"], // crust
      ["#ffffff", "#168046"], // leaf
      ["#ffffff", "#0d7c78"], // blue
      ["#ffffff", "#527410"], // olive
      ["#ffffff", "#cc4b12"], // cooking
      ["#ffffff", "#2f8522"], // health
    ];
    for (const [foreground, background] of lightWorldPairs) {
      expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
