/**
 * d5-theming.test.ts (D5) — static theming pins: the fixed sync maps id→token,
 * components consume var(--vertical-*) on public, semantic colors stay fixed,
 * the dark-safe tint utility exists, and admin never inherits the theme.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");

describe("D5 — the sync maps id → token (the bug fix)", () => {
  it("1/2/3. VerticalThemeSync resolves the color token, not the raw id", () => {
    const sync = read("src/components/layout/vertical-theme-sync.tsx");
    expect(sync).toContain("verticalTokenFromQuery");
    expect(sync).toContain('getVertical(id)?.color');
  });
  it("RecipesScreen spreads dataVertical on its root (SSR attr)", () => {
    expect(read("src/screens/recipes-screen.tsx")).toContain("...dataVertical(verticalToken)");
  });
  it("the recipe detail root carries its own vertical", () => {
    expect(read("src/screens/recipe-family-screen.tsx")).toContain("{...color.data}");
  });
});

describe("D5 — public surfaces consume the vertical tokens", () => {
  it("5. FilterChip active/idle-hover use the token", () => {
    const chip = read("src/components/retro/filter-chip.tsx");
    expect(chip).toContain("bg-[var(--vertical-primary)]");
    expect(chip).toContain("hover:border-[var(--vertical-primary)]");
    expect(chip).toContain("hover:tint-vertical");
  });
  it("7. the card hover border consumes the token (CSS scope)", () => {
    expect(read("src/app/globals.css")).toContain(".card-hover:hover");
    expect(read("src/app/globals.css")).toContain("var(--vertical-primary)");
  });
  it("8. the footer world dot consumes the token", () => {
    // the dot uses `c.bg` = the var chip from vertical-colors
    expect(read("src/components/layout/footer.tsx")).toContain("c.bg");
    expect(read("src/lib/vertical-colors.ts")).toContain("var(--vertical-primary)");
  });
});

describe("D5 — semantic colors stay fixed", () => {
  it("9. the kcal badge keeps its leaf (semantic) palette, not the page world", () => {
    const source = read("src/components/recipe/recipe-nutrition.tsx");
    // The shared helper emits the data-vertical attribute at runtime, so pin
    // the semantic default rather than requiring an inline HTML attribute.
    expect(source).toContain('verticalColor = "leaf"');
    expect(source).toContain("...dataVertical(verticalColor)");
  });
});

describe("D5 — dark-safe tint utility", () => {
  it("11. .tint-vertical is a registered utility using color-mix", () => {
    const css = read("src/app/globals.css");
    expect(css).toContain("@utility tint-vertical");
    expect(css).toContain("color-mix(in srgb, var(--vertical-primary) 14%, transparent)");
  });
});

describe("D5 — admin isolation", () => {
  it("10. the panel strips any leaked data-vertical from <html>", () => {
    expect(read("src/app/admin/(panel)/admin-chrome.tsx")).toContain('removeAttribute("data-vertical")');
  });
});
