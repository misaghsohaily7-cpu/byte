import { afterEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { sanitizeRelatedToolIds } from "@/lib/tools/calculator-registry";
import { projectArticleForAccess } from "@/lib/recipe-visibility";
import type { Article } from "@/data/types";
import {
  createAdminArticle,
  deleteAdminArticle,
  getAdminArticle,
  updateAdminArticle,
} from "@/lib/repositories/articles";
import {
  createAdminProduct,
  deleteAdminProduct,
  getAdminProduct,
  updateAdminProduct,
} from "@/lib/repositories/products";

const createdArticleIds: string[] = [];
const createdProductIds: string[] = [];

afterEach(async () => {
  while (createdArticleIds.length > 0) {
    const id = createdArticleIds.pop()!;
    await deleteAdminArticle(id).catch(() => undefined);
  }
  while (createdProductIds.length > 0) {
    const id = createdProductIds.pop()!;
    await deleteAdminProduct(id).catch(() => undefined);
  }
});

describe("related tools support", () => {
  it("sanitizes, trims, deduplicates, and caps tool slugs", () => {
    expect(
      sanitizeRelatedToolIds(["  bread-scaler ", "", "pizza-dough", "bread-scaler", "coffee-ratio"]),
    ).toEqual(["bread-scaler", "pizza-dough", "coffee-ratio"]);

    const many = Array.from({ length: 65 }, (_, idx) => `tool-${idx}`);
    expect(sanitizeRelatedToolIds(many)).toHaveLength(50);
    expect(sanitizeRelatedToolIds(undefined)).toEqual([]);
  });

  it("strips related_tool_ids on locked articles and preserves them when accessible", () => {
    const article: Article = {
      id: "art-1",
      access_level: "club",
      slug: "club-bread-guide",
      title_fa: "راهنمای نان",
      title_en: "Bread guide",
      excerpt_fa: "",
      excerpt_en: "",
      body_fa: [{ type: "paragraph", text: "متن" }],
      body_en: [{ type: "paragraph", text: "Body" }],
      cover: "",
      vertical: "bakery",
      tags: [],
      related_recipe_ids: [],
      related_article_ids: [],
      related_product_ids: [],
      related_tool_ids: ["bread-scaler", "starter-feed"],
      publish_date: "2026-01-01",
    };

    const guestView = projectArticleForAccess(article, "public");
    expect(guestView.content_locked).toBe(true);
    expect(guestView.related_tool_ids).toEqual([]);

    const clubView = projectArticleForAccess(article, "club");
    expect(clubView.content_locked).toBeUndefined();
    expect(clubView.related_tool_ids).toEqual(["bread-scaler", "starter-feed"]);
  });

  it("persists relatedToolIds for articles and products in Prisma repositories", async () => {
    const vertical = await db.vertical.findFirst({ select: { id: true } });
    expect(vertical).not.toBeNull();

    const uniqueSuffix = Date.now().toString(36);
    const createdArticle = await createAdminArticle({
      titleFa: "مقاله ابزار تست",
      titleEn: `Tool Link Article ${uniqueSuffix}`,
      verticalId: vertical!.id,
      relatedToolIds: ["bread-scaler", "bread-scaler"],
    });
    createdArticleIds.push(createdArticle.id);

    const loadedArticle = await getAdminArticle(createdArticle.id);
    expect(loadedArticle?.relatedToolIds).toEqual(["bread-scaler"]);

    await updateAdminArticle(createdArticle.id, {
      relatedToolIds: ["starter-feed", "pizza-dough"],
    });
    const updatedArticle = await getAdminArticle(createdArticle.id);
    expect(updatedArticle?.relatedToolIds).toEqual(["starter-feed", "pizza-dough"]);

    const createdProduct = await createAdminProduct({
      nameFa: "محصول ابزار تست",
      nameEn: `Tool Link Product ${uniqueSuffix}`,
      relatedToolIds: ["coffee-ratio"],
    });
    createdProductIds.push(createdProduct.id);

    const loadedProduct = await getAdminProduct(createdProduct.id);
    expect(loadedProduct?.relatedToolIds).toEqual(["coffee-ratio"]);

    await updateAdminProduct(createdProduct.id, {
      relatedToolIds: ["pan-size", "bread-scaler"],
    });
    const updatedProduct = await getAdminProduct(createdProduct.id);
    expect(updatedProduct?.relatedToolIds).toEqual(["pan-size", "bread-scaler"]);
  });
});
