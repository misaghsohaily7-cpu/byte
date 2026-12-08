import { beforeEach, describe, expect, it, vi } from "vitest";

const dbMock = vi.hoisted(() => ({
  recipe: { findMany: vi.fn(), count: vi.fn() },
  article: { findMany: vi.fn(), count: vi.fn() },
  product: { findMany: vi.fn(), count: vi.fn() },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: dbMock }));

import {
  queryPublicArticlesPage,
  queryPublicProductsPage,
  queryPublicRecipesPage,
} from "./index";

describe("Phase 3.1 SQL-paginated public query helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("clamps page and pageSize, builds SQL filters, and projects RecipeCardSummary", async () => {
    dbMock.recipe.findMany.mockResolvedValueOnce([
      {
        slug: "sourdough",
        titleFa: "نان خمیرترش",
        titleEn: "Sourdough",
        verticalId: "bakery",
        category: "bread",
        difficulty: "medium",
        prepMin: 20,
        cookMin: 40,
        descriptionFa: "توضیح",
        descriptionEn: "Desc",
        image: "/bread.webp",
        tags: [{ slug: "starter" }],
        partner: null,
        variations: [{ id: "v1" }, { id: "v2" }],
      },
    ]);
    dbMock.recipe.count.mockResolvedValueOnce(125);

    const res = await queryPublicRecipesPage({
      page: -3,
      pageSize: 999,
      vertical: "bakery",
      tag: "starter",
      ingredient: "flour",
      q: "bread",
      sort: "quickest",
    });

    expect(dbMock.recipe.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 0,
        take: 60,
        orderBy: [{ prepMin: "asc" }, { cookMin: "asc" }, { id: "asc" }],
      }),
    );
    expect(res).toMatchObject({
      total: 125,
      page: 1,
      pageSize: 60,
      totalPages: 3,
    });
    expect(res.items[0]).toMatchObject({
      slug: "sourdough",
      variationCount: 2,
      tags: ["starter"],
    });
  });

  it("scopes ingredient filter to allowed access levels so locked paid recipes cannot be probed", async () => {
    dbMock.recipe.findMany.mockResolvedValue([]);
    dbMock.recipe.count.mockResolvedValue(0);

    await queryPublicRecipesPage({ ingredient: "truffle-oil" });
    expect(dbMock.recipe.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            {
              accessLevel: { in: ["public"] },
              variations: {
                some: {
                  published: true,
                  accessLevel: { in: ["public"] },
                  items: { some: { ingredientId: "truffle-oil" } },
                },
              },
            },
          ]),
        }),
      }),
    );

    await queryPublicRecipesPage({ ingredient: "truffle-oil", accessLevel: "club" });
    expect(dbMock.recipe.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            {
              accessLevel: { in: ["public", "club"] },
              variations: {
                some: {
                  published: true,
                  accessLevel: { in: ["public", "club"] },
                  items: { some: { ingredientId: "truffle-oil" } },
                },
              },
            },
          ]),
        }),
      }),
    );
  });

  it("paginates articles with catalog-projected empty bodies and preserves reading time", async () => {
    dbMock.article.findMany.mockResolvedValueOnce([
      {
        id: "a1",
        accessLevel: "public",
        isSample: false,
        slug: "ferment-notes",
        titleFa: "تخمیر",
        titleEn: "Ferment",
        excerptFa: "خلاصه",
        excerptEn: "Excerpt",
        bodyFa: [{ type: "paragraph", text: "متن مقاله" }],
        bodyEn: [{ type: "paragraph", text: "Full article body" }],
        cover: "/a.webp",
        verticalId: "bakery",
        tagSlugs: null,
        tags: [{ slug: "ferment" }],
        relatedRecipeIds: [],
        relatedArticleIds: [],
        relatedProductIds: [],
        author: null,
        publishDate: new Date("2026-10-01T00:00:00.000Z"),
        updatedAt: new Date("2026-10-02T00:00:00.000Z"),
        takeawaysJson: null,
        seriesName: null,
        seriesPosition: null,
        metaTitleFa: null,
        metaTitleEn: null,
        metaDescriptionFa: null,
        metaDescriptionEn: null,
      },
    ]);
    dbMock.article.count.mockResolvedValueOnce(15);

    const res = await queryPublicArticlesPage({ page: 2, pageSize: 10, vertical: "bakery" });

    expect(dbMock.article.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 10, take: 10 }),
    );
    expect(res.totalPages).toBe(2);
    expect(res.items[0].body_fa).toEqual([]);
    expect(res.items[0].body_en).toEqual([]);
    expect(res.items[0].reading_minutes_en).toBe(1);
  });

  it("paginates products and applies inStockOnly filter", async () => {
    dbMock.product.findMany.mockResolvedValueOnce([
      {
        id: "p1",
        slug: "scale",
        nameFa: "ترازو",
        nameEn: "Scale",
        blurbFa: "دقیق",
        blurbEn: "Accurate",
        priceAmountToman: BigInt(950000),
        image: "/p.webp",
        verticalId: "coffee",
        published: true,
        tagSlugs: null,
        tags: [{ slug: "gear" }],
        relatedRecipeIds: [],
        relatedArticleIds: [],
        relatedProductIds: [],
        whyChoseFa: "چرا",
        whyChoseEn: "Why",
        inStock: true,
        stockQuantity: 4,
        reservedQuantity: 0,
        sku: "SC-1",
        imagesJson: ["/1.webp"],
        metaTitleFa: null,
        metaTitleEn: null,
        metaDescriptionFa: null,
        metaDescriptionEn: null,
        partner: null,
        updatedAt: new Date("2026-10-02T00:00:00.000Z"),
      },
    ]);
    dbMock.product.count.mockResolvedValueOnce(1);

    const res = await queryPublicProductsPage({ inStockOnly: true, q: "scale" });
    expect(res.total).toBe(1);
    expect(res.items[0].images).toBeUndefined();
    expect(res.items[0].why_chose_fa).toBeUndefined();
    expect(res.items[0].in_stock).toBe(true);
  });
});
