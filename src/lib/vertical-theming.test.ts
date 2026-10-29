/**
 * vertical-theming.test.ts — Rail F4: pins the vertical COLOR THEMING
 * contract — globals.css declares one var-token block per color token
 * (attribute value = the Vertical.color string), vertical-colors.ts
 * surfaces var-CONSUMING classes so call sites inherit dark-mode contrast
 * overrides, and unknown tokens fall back to mustard.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { VERTICAL_THEME_TOKENS, canonicalVerticalColor, getVerticalColor, verticalVar, dataVertical } from "@/lib/vertical-colors";

async function css(): Promise<string> {
  return readFile(path.join(process.cwd(), "src/app/globals.css"), "utf8");
}

describe("Rail F4 — vertical theming", () => {
  it("globals.css declares the four --vertical-* tokens for EVERY theme token", async () => {
    const src = await css();
    for (const token of VERTICAL_THEME_TOKENS) {
      const block = src.match(new RegExp(`\\[data-vertical="${token}"\\] \\{[^}]*\\}`));
      expect(block, `missing [data-vertical="${token}"] block`).toBeTruthy();
      for (const kind of ["--vertical-primary", "--vertical-text", "--vertical-accent", "--vertical-muted"]) {
        expect(block![0]).toContain(kind);
      }
    }
  });

  it("dark-mode contrast overrides exist for the bright fills (mustard/cooking/health)", async () => {
    const src = await css();
    expect(src).toContain('[data-theme="dark"] [data-vertical="mustard"]');
    expect(src).toContain('[data-theme="dark"] [data-vertical="cooking"],');
    expect(src).toContain('[data-theme="dark"] [data-vertical="health"] {');
    expect(src).toContain('[data-theme="dark"] [data-vertical="blue"] {');
  });

  it("the page-wide focus ring keeps a neutral high-contrast ink marker", async () => {
    const src = await css();
    expect(src).toMatch(/\[data-vertical\]:not\(\[data-vertical="none"\]\) :focus-visible \{[^}]*outline-color: var\(--color-ink\)/);
    expect(src).toMatch(/\[data-vertical\]:not\(\[data-vertical="none"\]\) :focus-visible \{[^}]*--tw-ring-color: var\(--color-ink\)/);
  });

  it("getVerticalColor returns var-consuming classes for every token (no hardcoded item hexes)", () => {
    for (const token of [...VERTICAL_THEME_TOKENS]) {
      const c = getVerticalColor(token);
      expect(c.data).toEqual({ "data-vertical": token });
      expect(c.chip).toContain("var(--vertical-primary)");
      expect(c.chip).toContain("var(--vertical-text)");
    }
  });

  it("unknown tokens fall back to mustard (legacy honesty rule)", () => {
    const c = getVerticalColor("brand-new-unknown");
    expect(c.data).toEqual({ "data-vertical": "mustard" });
  });

  it("normalizes legacy drinks rows to the new blue palette", () => {
    expect(canonicalVerticalColor("drinks", "leaf")).toBe("blue");
    expect(canonicalVerticalColor("bakery", "mustard")).toBe("mustard");
  });

  it("verticalVar + dataVertical helpers hit the documented shapes", () => {
    expect(verticalVar("cooking", "accent")).toBe("var(--vertical-accent)");
    expect(dataVertical("health")).toEqual({ "data-vertical": "health" });
  });

  it("F4-FIX — the shell sync island mirrors ?vertical= onto <html> (and clears it)", async () => {
    const sync = await readFile(
      path.join(process.cwd(), "src/components/layout/vertical-theme-sync.tsx"),
      "utf8",
    );
    expect(sync).toContain('document.documentElement');
    // D5 — the id is MAPPED to its color token before it hits <html>
    expect(sync).toContain("verticalTokenFromQuery");
    expect(sync).toContain('setAttribute("data-vertical", token)');
    // G-rule: the sync only reacts to ?vertical + path changes
    expect(sync).toContain("usePathname");
    expect(sync).toContain("useSearchParams");
  });

  it("F4-FIX — the neutral root fallback + synced interaction scope exist in globals.css", async () => {
    const src = await css();
    expect(src).toMatch(/:root \{[^}]*--vertical-primary: var\(--color-ink\)/);
    expect(src).toContain('[data-vertical]:not([data-vertical="none"]) .pressable,');
    expect(src).toMatch(/\[data-vertical\]:not\(\[data-vertical="none"\]\) \.pressable,\s*\[data-vertical\]:not\(\[data-vertical="none"\]\) \.pressable-sm \{\s*border-color: var\(--color-frame\);/);
    expect(src).not.toMatch(/\[data-vertical\]:not\(\[data-vertical="none"\]\) \.pressable:hover/);
    expect(src).toMatch(/\.card-hover:hover \{\s*\n\s*border-color: var\(--vertical-primary\);/);
    expect(src).toMatch(/\[data-vertical\]:not\(\[data-vertical="none"\]\) \.animate-spin \{[^}]*color: var\(--vertical-primary\);/);
  });
});
