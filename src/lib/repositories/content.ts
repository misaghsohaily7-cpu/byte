/**
 * Admin repository — CONTENT PUBLISH OVERVIEW (B1).
 *
 * The ONLY module the /admin/content surface touches the content tables
 * through (project convention — cf. users.ts / members.ts). Read side is a
 * light overview across Recipe/Article/Product (admin sees drafts too —
 * the PUBLIC data layer in src/data filters `published`, this does NOT).
 *
 * Write side: setContentPublished flips ONLY the `published` master flag
 * (B1 scope — per-locale statuses stay owned by the R4b publish engine).
 * The row's tagSlugs are returned so the caller can scope the revalidate
 * sweep to the affected /tags/<slug> pages, mirroring setRecipePublish.
 */
import { db } from "@/lib/db";

export type ContentKind = "recipe" | "article" | "product";

export type ContentOverviewRow = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  verticalId: string | null;
  published: boolean;
  /** recipes only */
  variationCount?: number;
  /** products only */
  inStock?: boolean;
};

export interface ContentOverview {
  recipes: ContentOverviewRow[];
  articles: ContentOverviewRow[];
  products: ContentOverviewRow[];
}

/** Light list across all three content kinds (drafts included). 3 queries. */
export async function listContentOverview(): Promise<ContentOverview> {
  const [recipes, articles, products] = await Promise.all([
    db.recipe.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        slug: true,
        titleFa: true,
        titleEn: true,
        verticalId: true,
        published: true,
        _count: { select: { variations: true } },
      },
    }),
    db.article.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        slug: true,
        titleFa: true,
        titleEn: true,
        verticalId: true,
        published: true,
      },
    }),
    db.product.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        slug: true,
        nameFa: true,
        nameEn: true,
        verticalId: true,
        published: true,
        inStock: true,
      },
    }),
  ]);

  return {
    recipes: recipes.map((r) => ({
      id: r.id,
      slug: r.slug,
      titleFa: r.titleFa,
      titleEn: r.titleEn,
      verticalId: r.verticalId,
      published: r.published,
      variationCount: r._count.variations,
    })),
    articles: articles.map((a) => ({
      id: a.id,
      slug: a.slug,
      titleFa: a.titleFa,
      titleEn: a.titleEn,
      verticalId: a.verticalId,
      published: a.published,
    })),
    products: products.map((p) => ({
      id: p.id,
      slug: p.slug,
      // Product names → the shared title columns of the overview row
      titleFa: p.nameFa,
      titleEn: p.nameEn,
      verticalId: p.verticalId,
      published: p.published,
      inStock: p.inStock,
    })),
  };
}

export type PublishResult = {
  id: string;
  published: boolean;
  /** tag slugs for the revalidate sweep scope (empty for articles/products is fine — sweep still runs) */
  tagSlugs: string[];
};

/**
 * Flip the master `published` flag on exactly one row. Only this field is
 * written. Null when the row does not exist (P2025) — never a throw.
 */
export async function setContentPublished(
  kind: ContentKind,
  id: string,
  published: boolean,
): Promise<PublishResult | null> {
  try {
    if (kind === "recipe") {
      const row = await db.recipe.update({
        where: { id },
        data: { published },
        select: { id: true, published: true, tagSlugs: true },
      });
      return {
        id: row.id,
        published: row.published,
        tagSlugs: (row.tagSlugs as string[] | null) ?? [],
      };
    }
    if (kind === "article") {
      const row = await db.article.update({
        where: { id },
        data: { published },
        select: { id: true, published: true, tagSlugs: true },
      });
      return {
        id: row.id,
        published: row.published,
        tagSlugs: (row.tagSlugs as string[] | null) ?? [],
      };
    }
    const row = await db.product.update({
      where: { id },
      data: { published },
      select: { id: true, published: true, tagSlugs: true },
    });
    return {
      id: row.id,
      published: row.published,
      tagSlugs: (row.tagSlugs as string[] | null) ?? [],
    };
  } catch {
    // P2025 — record not found
    return null;
  }
}
