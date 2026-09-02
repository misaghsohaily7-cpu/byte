import { db } from "@/lib/db";

/**
 * Admin repository — DASHBOARD STATS (R4a).
 *
 * PERFORMANCE RULE (owner): ≤3 DB queries per admin render.
 * The dashboard layout gate costs 1 (live role) — so stats + recent fit in
 * exactly 2 more: ONE subselect round-trip + ONE UNION round-trip.
 * ::int casts keep everything plain numbers (no BigInt marshalling).
 */

export type EntityStats = { total: number; draft: number };

export type DashboardStats = {
  recipes: EntityStats;
  articles: EntityStats;
  products: EntityStats;
  users: { total: number; staff: number };
  tags: number;
};

type StatsRow = {
  recipes_total: number;
  recipes_draft: number;
  articles_total: number;
  articles_draft: number;
  products_total: number;
  products_draft: number;
  users_total: number;
  users_staff: number;
  tags_total: number;
};

export async function getDashboardStats(): Promise<DashboardStats> {
  const rows = await db.$queryRaw<StatsRow[]>`SELECT
    (SELECT COUNT(*)::int FROM "Recipe")                             AS recipes_total,
    (SELECT COUNT(*)::int FROM "Recipe" WHERE "published" = false)   AS recipes_draft,
    (SELECT COUNT(*)::int FROM "Article")                            AS articles_total,
    (SELECT COUNT(*)::int FROM "Article" WHERE "published" = false)  AS articles_draft,
    (SELECT COUNT(*)::int FROM "Product")                            AS products_total,
    (SELECT COUNT(*)::int FROM "Product" WHERE "published" = false)  AS products_draft,
    (SELECT COUNT(*)::int FROM "User")                               AS users_total,
    (SELECT COUNT(*)::int FROM "User" WHERE "role" <> 'user')        AS users_staff,
    (SELECT COUNT(*)::int FROM "Tag")                                AS tags_total`;
  const r = rows[0];
  return {
    recipes: { total: r.recipes_total, draft: r.recipes_draft },
    articles: { total: r.articles_total, draft: r.articles_draft },
    products: { total: r.products_total, draft: r.products_draft },
    users: { total: r.users_total, staff: r.users_staff },
    tags: r.tags_total,
  };
}

export type RecentEditRow = {
  kind: "recipe" | "article" | "product";
  slug: string;
  titleFa: string;
  published: boolean;
  updatedAt: string; // ISO
};

/** Newest-updated across the three content models — ONE UNION round-trip. */
export async function getRecentlyEdited(limit = 8): Promise<RecentEditRow[]> {
  const rows = await db.$queryRaw<{
    kind: "recipe" | "article" | "product";
    slug: string;
    title_fa: string;
    published: boolean;
    updated_at: Date;
  }[]>`
    SELECT * FROM (
      SELECT 'recipe'  AS kind, slug, "titleFa" AS title_fa, "published" AS published, "updatedAt" AS updated_at FROM "Recipe"
      UNION ALL
      SELECT 'article' AS kind, slug, "titleFa" AS title_fa, "published" AS published, "updatedAt" AS updated_at FROM "Article"
      UNION ALL
      SELECT 'product' AS kind, slug, "nameFa"  AS title_fa, "published" AS published, "updatedAt" AS updated_at FROM "Product"
    ) u
    ORDER BY u.updated_at DESC
    LIMIT ${limit}`;

  return rows.map((r) => ({
    kind: r.kind,
    slug: r.slug,
    titleFa: r.title_fa,
    published: r.published,
    updatedAt: new Date(r.updated_at).toISOString(),
  }));
}
