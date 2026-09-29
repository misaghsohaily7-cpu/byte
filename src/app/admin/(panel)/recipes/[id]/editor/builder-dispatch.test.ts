/**
 * builder-dispatch.test.ts — Rail F3: pins the CODE-SPLIT contract in the
 * unified editor dispatch — the six dedicated builders load through
 * next/dynamic lazy importers (ssr:false), while the legacy BreadBuilder
 * stays a static import. Source-contract (strongest decidable pin without
 * touching the build graph from a test).
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Rail F3 — builder dispatch is code-split", () => {
  it("the six dedicated builders use dynamic(() => import(...)) with ssr:false", async () => {
    const src = await readFile(
      path.join(process.cwd(), "src/app/admin/(panel)/recipes/[id]/editor/recipe-editor.tsx"),
      "utf8",
    );
    for (const surface of [
      "BakeryBuilder",
      "PastryBuilder",
      "CookingBuilder",
      "HealthBuilder",
      "CoffeeBuilder",
      "DrinksBuilder",
    ]) {
      const mod = toKebabFile(surface);
      expect(src).toMatch(
        new RegExp(`const ${surface} = dynamic\\(\\(\\) => import\\("\\./${mod}"\\)\\.then`),
      );
    }
    // exactly six next/dynamic lazy arms, every one declaring ssr:false
    expect(src.match(/dynamic\(/g)?.length).toBe(6);
    expect((src.match(/ssr: false/g) ?? []).length).toBe(6);
  });

  it("BreadBuilder remains statically imported (fallback + extraction host)", async () => {
    const src = await readFile(
      path.join(process.cwd(), "src/app/admin/(panel)/recipes/[id]/editor/recipe-editor.tsx"),
      "utf8",
    );
    expect(src).toContain('import { BreadBuilder } from "./bread-builder";');
    expect(src).not.toMatch(/const BreadBuilder = dynamic/);
  });

  it("registries state is server-seeded — no client bundle fetch effect remains", async () => {
    const src = await readFile(
      path.join(process.cwd(), "src/app/admin/(panel)/recipes/[id]/editor/recipe-editor.tsx"),
      "utf8",
    );
    expect(src).toContain("initialRegistries = null");
    expect(src).not.toContain('fetch("/api/admin/registries")');
  });
});

function toKebabFile(name: string): string {
  // BakeryBuilder → bakery-builder (the on-disk module file names)
  return name
    .replace(/Builder$/, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase() + "-builder";
}
