/**
 * cook-static.test.ts (CM1) — static pins for the step screen, completion,
 * exit, theming wrapper, the .cook-text utility, the scope lock (no PRO TIP)
 * and the seed enrichment.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const COOK = "src/app/(site)/recipes/[slug]/cook/cook-screen.tsx";

describe("CM1 — step screen", () => {
  const src = read(COOK);
  it("10. uses .cook-text, a progress count, and the step image", () => {
    expect(src).toContain("cook-text");
    expect(src).toMatch(/مرحله/);
    expect(src).toContain("step.image");
  });
  it("16. exposes an aria-live step announcement", () => {
    expect(src).toContain('aria-live="polite"');
    expect(src).toContain("از");
  });
  it("11. NO PRO-TIP markup in v1 (scope lock)", () => {
    expect(src).not.toContain("is_pro_tip");
  });
});

describe("CM1 — exit + completion", () => {
  const src = read(COOK);
  it("12. renders the exit confirm dialog", () => {
    expect(src).toContain("AlertDialog");
    expect(src).toContain("از حالت آشپزی خارج می‌شوید؟");
  });
  it("13. completion shows نوش جان + share + author", () => {
    expect(src).toContain("نوش جان!");
    expect(src).toContain("Share2");
    expect(src).toContain("recipe.author");
  });
});

describe("CM1 — route + theming + utility + seed", () => {
  const route = read("src/app/(site)/recipes/[slug]/cook/page.tsx");
  it("14. unknown/unpublished slug → notFound (public data layer)", () => {
    expect(route).toContain("notFound()");
    expect(route).toContain("getRecipeBySlug");
  });
  it("15. the wrapper carries the recipe's vertical token", () => {
    expect(route).toContain("dataVertical(token)");
    expect(route).toContain("?.color");
  });
  it("the .cook-text utility exists in globals.css", () => {
    const css = read("src/app/globals.css");
    expect(css).toContain("@utility cook-text");
    expect(css).toContain("1.25rem");
  });
  it("seed enrichment adds a cooking + a drinks recipe", () => {
    const seed = read("prisma/seed-cook-demo.mjs");
    expect(seed).toContain("soup-jo");
    expect(seed).toContain("cold-brew");
    expect(seed).toContain('verticalId: "cooking"');
    expect(seed).toContain('verticalId: "drinks"');
    expect(seed).toContain('measureMode: "standard"');
    expect(seed).toContain('measureMode: "ratio"');
  });
});
