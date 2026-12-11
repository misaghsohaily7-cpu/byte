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
const COOK = "src/app/(cook)/recipes/[slug]/cook/cook-screen.tsx";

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
    expect(src).toContain("از ${modeName} خارج می‌شوی؟");
    expect(src).toContain("Leave ${guidedModeLabel(guidedMode, false)}?");
    expect(src).toContain("variationHref(recipe.slug, variation.slug)");
  });
  it("13. completion shows نوش جان + share + author", () => {
    expect(src).toContain("نوش جان!");
    expect(src).toContain("Share2");
    expect(src).toContain("variation.author");
    expect(src).not.toContain("recipe.author");
  });
});

describe("CM1 — route + theming + utility + seed", () => {
  const route = read("src/app/(cook)/recipes/[slug]/guided-mode-page.tsx");
  it("14. unknown/unpublished slug → notFound (public data layer)", () => {
    expect(route).toContain("notFound()");
    expect(route).toContain("getSiteRecipeBundle(slug)");
    expect(route).toContain("bundle.recipe.variations.length === 0");
  });
  it("15. the wrapper carries the recipe's vertical token", () => {
    expect(route).toContain("dataVertical(token)");
    expect(route).toContain("vertical?.color");
  });
  it("has a visible Cook Mode link on recipe and variation cards", () => {
    const family = read("src/screens/recipe-family-screen.tsx");
    const variation = read("src/screens/variation-screen.tsx");
    expect(family).toContain("resolveRecipeGuidedMode(recipe, variation)");
    expect(variation).toContain("resolveRecipeGuidedMode(recipe, variation)");
    expect(family).toContain("guidedModeHref(recipe.slug, variation.slug,");
    expect(variation).toContain("guidedModeHref(recipe.slug, variation.slug,");
    expect(family).toContain("guidedModeLabel(");
    expect(variation).toContain("guidedModeLabel(");
  });
  it("the .cook-text utility exists in globals.css", () => {
    const css = read("src/app/globals.css");
    expect(css).toContain("@utility cook-text");
    expect(css).toContain("1.25rem");
  });
  it("Cook Mode is isolated from the public shell and does not use invisible tap zones", () => {
    const src = read(COOK);
    const layout = read("src/app/(cook)/layout.tsx");
    expect(layout).not.toContain("PublicShell");
    expect(route).toContain("<ContentProvider content={content}>");
    expect(src).toContain("data-cook-mode");
    expect(src).not.toContain("pointer-events-none absolute inset-0");
    expect(src).toContain('dir={dir}');
  });
  it("shows the destination language in the Cook Mode language switch", () => {
    const src = read(COOK);
    expect(src).toContain('{isFa ? "EN" : "FA"}');
    expect(src).toContain('aria-label={isFa ? "Switch language to English" : "تغییر زبان به فارسی"}');
  });
  it("exposes all four guide routes and supports old /cook redirects", () => {
    for (const mode of ["cook", "bake", "brew", "mix"]) {
      expect(read(`src/app/(cook)/recipes/[slug]/${mode}/page.tsx`)).toContain(`requestedMode: "${mode}"`);
    }
    expect(route).toContain("shouldRedirectLegacyCook(recipe.vertical, explicitMode)");
    expect(route).toContain("getSiteRecipeBundle(slug)");
    const snapshot = read("src/lib/site-content.ts");
    expect(snapshot).toContain("resolveViewer()");
    expect(snapshot).toContain("getCachedRecipeDetail(slug, viewer.accessLevel)");
    expect(snapshot).toContain("getPublicRecipeWithIngredients(slug, access)");
    // The same projection used by Cook Mode strips protected step bodies
    // before the server snapshot is serialized; unit coverage lives here.
    const visibility = read("src/lib/recipe-visibility.test.ts");
    expect(visibility).toContain("removes locked step text and pro notes for guests before serialization");
    expect(visibility).toContain("JSON.stringify(guest)");
    expect(visibility).toContain("Secret pro tip");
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
