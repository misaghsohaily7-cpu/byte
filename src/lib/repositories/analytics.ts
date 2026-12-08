import { db } from "@/lib/db";
import { withMemoryCache } from "@/lib/memory-cache";
import {
  buildCreatorAnalytics,
  buildCreatorAnalyticsFromDaily,
  mergeCreatorAnalytics,
  type AnalyticsRow,
  type CreatorAnalytics,
  type DailyAggRow,
} from "@/lib/analytics/aggregate";
import { utcDateKey } from "@/lib/analytics/track";

/**
 * analytics.ts (I4) — the ONLY module that touches the analytics tables.
 * Reads/writes are small + indexed; the public beacon path is a single insert.
 */

export type RecordPageViewInput = {
  entityType: "creator" | "recipe" | "article" | "product";
  entityId: string;
  date: Date;
  hour: number;
  referrer: string | null;
  sessionHash: string;
};

export async function recordPageView(input: RecordPageViewInput): Promise<void> {
  await db.pageView.create({ data: input });
}

/** Existence validation for the beacon across public BYTE entities. */
export async function analyticsEntityExists(
  entityType: "creator" | "recipe" | "article" | "product",
  entityId: string,
): Promise<boolean> {
  if (entityType === "creator") {
    const u = await db.user.findFirst({
      where: { id: entityId, creatorEnabled: true },
      select: { id: true },
    });
    return !!u;
  }
  if (entityType === "article") {
    const a = await db.article.findFirst({
      where: { OR: [{ id: entityId }, { slug: entityId }], published: true },
      select: { id: true },
    });
    return !!a;
  }
  if (entityType === "product") {
    const p = await db.product.findFirst({
      where: { OR: [{ id: entityId }, { slug: entityId }], published: true },
      select: { id: true },
    });
    return !!p;
  }
  const r = await db.recipe.findUnique({ where: { id: entityId }, select: { id: true } });
  return !!r;
}

/** Recipe detail page: is this recipe's author a creator? (for tracking) */
export async function getRecipeAnalyticsContext(
  slug: string,
): Promise<{ recipeId: string; authorIsCreator: boolean } | null> {
  return withMemoryCache(`analytics:recipe-ctx:${slug}`, 60_000, async () => {
    const r = await db.recipe.findUnique({
      where: { slug },
      select: { id: true, author: { select: { creatorEnabled: true } } },
    });
    if (!r) return null;
    return { recipeId: r.id, authorIsCreator: r.author?.creatorEnabled === true };
  });
}

const seen = (ids: string[]) =>
  ids.length ? [{ entityType: "recipe", entityId: { in: ids } }] : [];

/** Full creator report over the last `days` (default 30), zero-filled series. */
export async function getCreatorAnalytics(creatorId: string, days = 30): Promise<CreatorAnalytics> {
  const today = new Date();
  const from = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - (days - 1) * 86_400_000,
  );

  const recipes = await db.recipe.findMany({
    where: { authorId: creatorId },
    select: { id: true, titleFa: true, titleEn: true },
  });
  const ids = recipes.map((r) => r.id);
  const recipeTitles = new Map(recipes.map((r) => [r.id, r.titleFa || r.titleEn]));

  const scope = {
    date: { gte: from },
    OR: [{ entityType: "creator", entityId: creatorId }, ...seen(ids)],
  };

  const [rawRows, dailyRows] = await Promise.all([
    db.pageView.findMany({
      where: scope,
      select: { entityType: true, entityId: true, date: true, sessionHash: true, referrer: true },
    }),
    db.pageViewDaily.findMany({
      where: scope,
      select: {
        entityType: true,
        entityId: true,
        date: true,
        views: true,
        uniqueVisitors: true,
        topReferrers: true,
      },
    }),
  ]);

  const rolledEntityDays = new Set(
    dailyRows.map((r) => `${r.entityType}|${r.entityId}|${utcDateKey(r.date)}`),
  );
  const raw: AnalyticsRow[] = rawRows
    .filter((r) => !rolledEntityDays.has(`${r.entityType}|${r.entityId}|${utcDateKey(r.date)}`))
    .map((r) => ({
    entityType: r.entityType,
    entityId: r.entityId,
    day: utcDateKey(r.date),
    sessionHash: r.sessionHash,
    referrer: r.referrer,
  }));
  const daily: DailyAggRow[] = dailyRows.map((r) => ({
    entityType: r.entityType,
    entityId: r.entityId,
    day: utcDateKey(r.date),
    views: r.views,
    uniqueVisitors: r.uniqueVisitors,
    topReferrers: (r.topReferrers as { domain: string; count: number }[] | null) ?? [],
  }));

  // Merge complete source rankings before applying the final top-5 cap.
  const opts = { today, days, recipeTitles, topN: Number.MAX_SAFE_INTEGER };
  return mergeCreatorAnalytics([
    buildCreatorAnalyticsFromDaily(daily, opts),
    buildCreatorAnalytics(raw, opts),
  ]);
}

/** All-time views for one entity (daily rollups + not-yet-rolled raw rows). */
export async function getEntityTotalViews(
  entityType: "creator" | "recipe",
  entityId: string,
): Promise<number> {
  return withMemoryCache(`analytics:entity-views:${entityType}:${entityId}`, 60_000, async () => {
    const now = new Date();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const [agg, raw] = await Promise.all([
      db.pageViewDaily.aggregate({
        where: { entityType, entityId },
        _sum: { views: true },
      }),
      // Closed-day raw rows have a daily replacement; only today's rows still
      // contribute from PageView while the next rollup is pending.
      db.pageView.count({ where: { entityType, entityId, date: { gte: today } } }),
    ]);
    return (agg._sum.views ?? 0) + raw;
  });
}

/** All-time views across a creator's profile + all their recipes (dashboard). */
export async function getCreatorTotalViews(creatorId: string): Promise<number> {
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const [recipes, creatorDaily, creatorRaw] = await Promise.all([
    db.recipe.findMany({ where: { authorId: creatorId }, select: { id: true } }),
    db.pageViewDaily.aggregate({ where: { entityType: "creator", entityId: creatorId }, _sum: { views: true } }),
    db.pageView.count({ where: { entityType: "creator", entityId: creatorId, date: { gte: today } } }),
  ]);
  const ids = recipes.map((r) => r.id);

  let recipeTotal = 0;
  if (ids.length) {
    const [recipeDaily, recipeRaw] = await Promise.all([
      db.pageViewDaily.aggregate({ where: { entityType: "recipe", entityId: { in: ids } }, _sum: { views: true } }),
      db.pageView.count({ where: { entityType: "recipe", entityId: { in: ids }, date: { gte: today } } }),
    ]);
    recipeTotal = (recipeDaily._sum.views ?? 0) + recipeRaw;
  }

  return (creatorDaily._sum.views ?? 0) + creatorRaw + recipeTotal;
}
