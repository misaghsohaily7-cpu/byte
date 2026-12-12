/**
 * Admin repository — CONTENT PUBLISH OVERVIEW (B1).
 *
 * The ONLY module the /admin/content surface touches the content tables
 * through (project convention — cf. users.ts / members.ts). Read side is a
 * light overview across Recipe/Article/Product (admin sees drafts too —
 * the PUBLIC data layer in src/data filters `published`, this does NOT).
 *
 * Write side: recipe publication is delegated to the shared recipe publish
 * engine so locale status, master visibility, and the publication gate stay
 * consistent. Article and product publication continue to use their own
 * master flag. The row's tagSlugs scope the revalidation sweep.
 */
import { db } from "@/lib/db";
import { setRecipePublish } from "@/lib/repositories/recipes";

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
  news: ContentOverviewRow[];
  articles: ContentOverviewRow[];
  products: ContentOverviewRow[];
}

function isNewsArticleRow(article: { tagSlugs: unknown; tags: Array<{ slug: string }> }): boolean {
  const jsonSlugs = Array.isArray(article.tagSlugs) ? article.tagSlugs : [];
  return jsonSlugs.includes("news") || article.tags.some((t) => t.slug === "news");
}

/** Light list across recipes, news, articles & products (drafts included). 3 queries. */
export async function listContentOverview(): Promise<ContentOverview> {
  const [recipes, allArticles, products] = await Promise.all([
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
        tagSlugs: true,
        tags: { select: { slug: true } },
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

  const newsRows: ContentOverviewRow[] = [];
  const articleRows: ContentOverviewRow[] = [];
  for (const a of allArticles) {
    const row: ContentOverviewRow = {
      id: a.id,
      slug: a.slug,
      titleFa: a.titleFa,
      titleEn: a.titleEn,
      verticalId: a.verticalId,
      published: a.published,
    };
    if (isNewsArticleRow(a)) {
      newsRows.push(row);
    } else {
      articleRows.push(row);
    }
  }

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
    news: newsRows,
    articles: articleRows,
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
 * Update visibility on exactly one row. Recipes go through the shared
 * locale-aware publication gate; articles/products use their master flag.
 * Null when the row does not exist (P2025) — never a throw.
 */
export async function setContentPublished(
  kind: ContentKind,
  id: string,
  published: boolean,
  actorId?: string,
): Promise<PublishResult | null> {
  try {
    if (kind === "recipe") {
      // Keep locale intent and master visibility consistent, and reuse the
      // stored-content completeness gate used by the recipe publish route.
      const outcome = await setRecipePublish(id, "all", published ? "publish" : "unpublish", actorId);
      if (!outcome) return null;
      return {
        id,
        published: outcome.published,
        // The recipe repository already invalidated the scoped tag pages.
        tagSlugs: [],
      };
    }
    if (kind === "article") {
      const row = await db.$transaction(async (tx) => {
        const before = await tx.article.findUnique({ where: { id }, select: { published: true } });
        if (!before) return null;
        const updated = await tx.article.update({
          where: { id },
          data: { published },
          select: { id: true, published: true, tagSlugs: true },
        });
        if (actorId && before.published !== updated.published) await tx.adminAuditEvent.create({ data: {
          actorId, action: "content_publication_changed", entityType: "article", entityId: id,
          beforeJson: { published: before.published }, afterJson: { published: updated.published },
        } });
        return updated;
      });
      if (!row) return null;
      return {
        id: row.id,
        published: row.published,
        tagSlugs: (row.tagSlugs as string[] | null) ?? [],
      };
    }
    const row = await db.$transaction(async (tx) => {
      const before = await tx.product.findUnique({ where: { id }, select: { published: true } });
      if (!before) return null;
      const updated = await tx.product.update({
        where: { id },
        data: { published },
        select: { id: true, published: true, tagSlugs: true },
      });
      if (actorId && before.published !== updated.published) await tx.adminAuditEvent.create({ data: {
        actorId, action: "content_publication_changed", entityType: "product", entityId: id,
        beforeJson: { published: before.published }, afterJson: { published: updated.published },
      } });
      return updated;
    });
    if (!row) return null;
    return {
      id: row.id,
      published: row.published,
      tagSlugs: (row.tagSlugs as string[] | null) ?? [],
    };
  } catch (error) {
    if (error instanceof Error && error.message === "publish_incomplete") throw error;
    // Prisma P2025 — record not found. Other failures must stay visible.
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2025") return null;
    throw error;
  }
}
