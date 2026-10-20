/**
 * d3-layout.test.ts (D3) — static layout-integrity pins:
 *  1) dashboard stat de-duplication,
 *  4) admin recipes mobile stacked cards,
 *  5) 2xl density classes,
 *  6) use-mobile removed with no dangling imports,
 *  7) the void diagnosis (reveal sections are the artifact cause).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const exists = (p: string) => fs.existsSync(path.join(ROOT, p));

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) walk(rel, out);
    else if (/\.tsx?$/.test(e.name)) out.push(rel);
  }
  return out;
}

describe("D3 — dashboard stat de-duplication", () => {
  const src = read("src/app/admin/(panel)/page.tsx");
  it("1. RECIPES is a stat card exactly once; the duplicate row is gone", () => {
    expect((src.match(/label="RECIPES"/g) ?? []).length).toBe(1);
    expect(src).not.toContain('aria-label="Content statistics"');
    expect(src).not.toContain('label="Recipes"');
    // the USERS/TAGS card survives (moved into the top strip)
    expect(src).toContain("USERS / TAGS");
  });
});

describe("D3 — admin recipes mobile stacked cards", () => {
  const src = read("src/app/admin/(panel)/recipes/recipes-client.tsx");
  it("4. a md:hidden card list + a hidden md:block table are present", () => {
    expect(src).toContain("data-mobile-recipe-cards");
    expect(src).toContain("md:hidden");
    expect(src).toMatch(/className="hidden (?:border-2|surface-raised)[^"]*md:block"/);
  });
});

describe("D3 — 2xl density", () => {
  it("5. public list grids gain 2xl:grid-cols-4 + a wider 2xl shell", () => {
    for (const f of [
      "src/screens/recipes-screen.tsx",
      "src/screens/log-screen.tsx",
      "src/screens/home-dynamic-sections.tsx",
    ]) {
      expect(read(f)).toContain("2xl:grid-cols-4");
    }
    expect(read("src/screens/recipes-screen.tsx")).toContain("2xl:max-w-[1280px]");
  });
});

describe("D3 — use-mobile removed", () => {
  it("6. the orphaned hook is deleted and unreferenced", () => {
    expect(exists("src/hooks/use-mobile.ts")).toBe(false);
    for (const file of walk("src")) {
      if (/\.test\.tsx?$/.test(file)) continue; // this file names the string
      expect(fs.readFileSync(path.join(ROOT, file), "utf8").includes("use-mobile")).toBe(false);
    }
  });
});

describe("D3 — void diagnosis pin", () => {
  it("7. reveal sections are the artifact cause (GSAP sets opacity 0 pre-scroll)", () => {
    const motion = read("src/components/motion/motion-root.tsx");
    expect(motion).toContain("[data-reveal]");
    expect(motion).toContain("opacity: 0");
  });
});
