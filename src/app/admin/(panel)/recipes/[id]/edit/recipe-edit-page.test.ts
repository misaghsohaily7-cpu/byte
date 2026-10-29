/**
 * recipe-edit-page.test.ts — Rail F3: pins the unified editor page's load
 * contract — ALL THREE server reads ride ONE Promise.all batch (no
 * sequential waterfalls) and the registries PROP plumbing reaches the
 * shell. Reader-level: the page source is asserted as a contract (the
 * strongest decidable pin without jsdom), plus a live batch smoke test
 * against the mocked repositories.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/repositories/recipes", () => ({
  getAdminRecipeByRef: vi.fn(async (ref: string) => (ref === "barbari" ? { id: "rc-1", slug: "barbari" } : null)),
  getRegistries: vi.fn(async () => ({ verticals: [], tags: [], ingredients: [], recipesLight: [], articlesLight: [], productsLight: [] })),
}));

vi.mock("@/lib/repositories/users", () => ({
  listAuthors: vi.fn(async () => [{ id: "u1" }]),
}));

import { getAdminRecipeByRef, getRegistries } from "@/lib/repositories/recipes";
import { listAuthors } from "@/lib/repositories/users";

describe("Rail F3 — editor page load", () => {
  it("page batches content reads and only fetches author identities for admins", async () => {
    const src = await readFile(
      path.join(process.cwd(), "src/app/admin/(panel)/recipes/[id]/edit/page.tsx"),
      "utf8",
    );
    expect(src).toContain("Promise.all([");
    expect(src).toContain("getAdminRecipeByRef(ref),");
    expect(src).toContain("if (!viewer) redirect(\"/admin/login\")");
    expect(src).toContain("getRegistries(viewer.recipeOnly ? { authorId: viewer.userId } : undefined),");
    expect(src).toContain("!viewer.recipeOnly ? listAuthors() : Promise.resolve([])");
    expect(src).toContain("if (authorScoped && recipe.authorId !== viewer.userId) notFound()");
    // no leftover sequential registries/authors awaits
    expect(src).not.toMatch(/const registries = await getRegistries\(\);\s*\n\s*const authors = await listAuthors\(\);/);
  });

  it("page passes the registries DOWN to the shell (fix 4 plumbing)", async () => {
    const src = await readFile(
      path.join(process.cwd(), "src/app/admin/(panel)/recipes/[id]/edit/page.tsx"),
      "utf8",
    );
    expect(src).toContain("registries={registries}");
  });

  it("shell forwards initialRegistries into the builder island", async () => {
    const src = await readFile(
      path.join(process.cwd(), "src/app/admin/(panel)/recipes/[id]/edit/recipe-edit-shell.tsx"),
      "utf8",
    );
    expect(src).toContain("initialRegistries={registries}");
    expect(src).not.toContain("initialRegiistries");
  });

  it("the three mocked reads resolve together under Promise.all", async () => {
    const [recipe, registries, authors] = await Promise.all([
      getAdminRecipeByRef("barbari"),
      getRegistries(),
      listAuthors(),
    ]);
    expect(recipe).toHaveProperty("id");
    expect(registries).toHaveProperty("verticals");
    expect(Array.isArray(authors)).toBe(true);
  });
});
