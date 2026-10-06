/**
 * hygiene.test.ts (D2) — static checks: dead ui primitives removed, no raw
 * hex in component classNames, Persian prose uses .body-fa, dark prose uses
 * the muted-on-dark token, and the Bronze chip is token-driven.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { TIER_CONFIG } from "@/lib/tiers/tier-types";

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) walk(rel, out);
    else if (/\.tsx?$/.test(e.name)) out.push(rel);
  }
  return out;
}

describe("D2 — dead shadcn primitives removed", () => {
  const deleted = [
    "accordion",
    "aspect-ratio",
    "avatar",
    "badge",
    "breadcrumb",
    "card",
    "collapsible",
    "context-menu",
    "hover-card",
    "menubar",
    "navigation-menu",
    "pagination",
    "progress",
    "radio-group",
    "scroll-area",
    "sidebar",
    "slider",
    "toggle-group",
    "separator",
    "skeleton",
    "tooltip",
    "toggle",
  ];
  it("7. zero-import ui files are gone and no source imports them", () => {
    for (const name of deleted) {
      expect(fs.existsSync(path.join(ROOT, "src/components/ui", `${name}.tsx`))).toBe(false);
    }
    const src = walk("src");
    for (const file of src) {
      const text = fs.readFileSync(path.join(ROOT, file), "utf8");
      for (const name of deleted) {
        expect(text.includes(`@/components/ui/${name}"`)).toBe(false);
      }
    }
  });
});

describe("D2 — no raw hex in component classNames", () => {
  it("6. no component className carries a #hex literal", () => {
    const offenders: string[] = [];
    for (const file of walk("src/components")) {
      const text = fs.readFileSync(path.join(ROOT, file), "utf8");
      // only flag hex inside a className=... string (SVG fills / style objects are allowed)
      for (const m of text.matchAll(/className=(?:"|\{`|')[\s\S]*?(?:"|`|')/g)) {
        if (/#[0-9a-fA-F]{3,8}\b/.test(m[0])) offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe("D2 — Persian prose + dark contrast tokens applied", () => {
  it("3. the recipe card description uses .body-fa", () => {
    expect(read("src/components/retro/recipe-card.tsx")).toContain("body-fa");
  });
  it("4. the recipe story paragraphs use .body-fa", () => {
    const src = read("src/screens/recipe-family-screen.tsx");
    expect(src).toContain("body-fa");
    expect(src).toContain("body-fa-lg");
  });
  it("the footer tagline uses the muted-on-dark token", () => {
    expect(read("src/components/layout/footer.tsx")).toContain("text-muted-on-dark");
  });
});

describe("D2 — Bronze tier chip is token-driven", () => {
  it("5. bronze chip uses bg-bronze, not an inline hex", () => {
    expect(TIER_CONFIG.bronze.chip).toContain("bg-bronze");
    expect(TIER_CONFIG.bronze.chip).not.toMatch(/#[0-9a-fA-F]/);
  });
});
