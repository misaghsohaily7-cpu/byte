/**
 * preview-db.test.ts — Rail E8 LIVE proof (local Postgres, read-mostly):
 *   Test 4: a slug that is a DRAFT returns from getRecipePreviewBySlug while
 *           the public getRecipeBySlug returns undefined.
 *   Test 8: the public route stays gated for the same slug.
 * A throwaway unpublished recipe is created and deleted here (rail9 pattern).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getRecipeBySlug, getRecipePreviewBySlug } from "@/data";
import { db } from "@/lib/db";

const SLUG = "rail-e8-preview-draft";
let created = false;

beforeAll(async () => {
  await db.recipe.deleteMany({ where: { slug: SLUG } }).catch(() => undefined);
  await db.recipe.create({
    data: {
      slug: SLUG,
      verticalId: "bakery",
      titleFa: "پیش‌نمایش تست",
      titleEn: "Preview Test Draft",
      descriptionFa: "",
      descriptionEn: "",
      storyFa: [] as never,
      storyEn: [] as never,
      image: "/uploads/none.svg",
      difficulty: "easy",
      prepMin: 0,
      cookMin: 0,
      relatedRecipeIds: [] as never,
      relatedArticleIds: [] as never,
      relatedProductIds: [] as never,
      published: false,
    },
  });
  created = true;
});

afterAll(async () => {
  if (created) await db.recipe.deleteMany({ where: { slug: SLUG } });
});

describe("Rail E8 — draft preview data path", () => {
  it("Test 4: the DRAFT is visible to the preview getter", async () => {
    const draft = await getRecipePreviewBySlug(SLUG);
    expect(draft).toBeDefined();
    expect(draft?.title_en).toBe("Preview Test Draft");
  });

  it("Test 8: the PUBLIC getter still 404-gates the same draft", async () => {
    expect(await getRecipeBySlug(SLUG)).toBeUndefined();
  });
});
