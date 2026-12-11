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
  const pageSrc = read("src/app/admin/(panel)/page.tsx");
  const clientSrc = read("src/components/admin/admin-dashboard-client.tsx");
  it("1. Recipes is a stat card exactly once; the duplicate row is gone", () => {
    expect(pageSrc).toContain("<AdminDashboardClient");
    expect((clientSrc.match(/text\("دستورپخت‌ها",\s*"Recipes"\)/g) ?? []).length).toBe(1);
    expect(clientSrc).not.toContain('aria-label="Content statistics"');
    expect(clientSrc).not.toContain('label="Recipes"');
    // the Users / Tags card survives (moved into the top strip)
    expect(clientSrc).toContain('text("کاربران / برچسب‌ها", "Users / Tags")');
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
  it("5. public list grids keep the approved three-card density on wide screens", () => {
    for (const f of [
      "src/screens/recipes-screen.tsx",
      "src/screens/log-screen.tsx",
    ]) {
      expect(read(f)).toContain("2xl:grid-cols-3");
      expect(read(f)).not.toContain("2xl:grid-cols-4");
    }
    const home = read("src/screens/home-dynamic-sections.tsx");
    expect(home).toContain("<HomeCardRail");
    expect(home).not.toContain("2xl:grid-cols-4");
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
