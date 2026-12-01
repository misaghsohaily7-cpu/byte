/**
 * hygiene.test.ts (D2) — static checks: full Neobrutalism UI primitives present,
 * no raw hex in component classNames, Persian prose uses .body-fa, dark prose
 * uses the muted-on-dark token, and the Bronze chip is token-driven.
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

describe("D2 — complete Neobrutalism UI primitive registry", () => {
  const primitives = [
    "accordion",
    "alert",
    "alert-dialog",
    "aspect-ratio",
    "avatar",
    "badge",
    "breadcrumb",
    "button",
    "button-group",
    "calendar",
    "card",
    "carousel",
    "checkbox",
    "collapsible",
    "combobox",
    "command",
    "context-menu",
    "data-table",
    "date-picker",
    "dialog",
    "drawer",
    "dropdown-menu",
    "form",
    "hover-card",
    "image-card",
    "input",
    "input-otp",
    "label",
    "marquee",
    "menubar",
    "native-select",
    "navigation-menu",
    "pagination",
    "popover",
    "progress",
    "radio-group",
    "resizable",
    "scroll-area",
    "select",
    "separator",
    "sheet",
    "sidebar",
    "skeleton",
    "slider",
    "sonner",
    "surface",
    "switch",
    "table",
    "tabs",
    "textarea",
    "toast",
    "toaster",
    "toggle",
    "toggle-group",
    "tooltip",
  ];
  it("all documented Neobrutalism primitives are present in src/components/ui", () => {
    for (const name of primitives) {
      expect(fs.existsSync(path.join(ROOT, "src/components/ui", `${name}.tsx`))).toBe(true);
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
