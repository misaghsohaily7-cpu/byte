import { db } from "@/lib/db";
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
  entityType: "creator" | "recipe";
  entityId: string;
  date: Date;
  hour: number;
  referrer: string | null;
  sessionHash: string;
};

export async function recordPageView(input: RecordPageViewInput): Promise<void> {
  await db.pageView.create({ data: input });
}

/** Existence validation for the beacon (creator must be an influencer). */
export async function analyticsEntityExists(
  entityType: "creator" | "recipe",
  entityId: string,
): Promise<boolean> {
  if (entityType === "creator") {
    const u = await db.user.findFirst({
      where: { id: entityId, role: "influencer" },
      select: { id: true },
    });
    return !!u;
  }
  const r = await db.recipe.findUnique({ where: { id: entityId }, select: { id: true } });
  return !!r;
}

/** Recipe detail page: is this recipe's author an influencer? (for tracking) */
export async function getRecipeAnalyticsContext(
  slug: string,
): Promise<{ recipeId: string; authorIsInfluencer: boolean } | null> {
  const r = await db.recipe.findUnique({
    where: { slug },
    select: { id: true, author: { select: { role: true } } },
  });
  if (!r) return null;
  return { recipeId: r.id, authorIsInfluencer: r.author?.role === "influencer" };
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

  const raw: AnalyticsRow[] = rawRows.map((r) => ({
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

  const opts = { today, days, recipeTitles };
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
  const [agg, raw] = await Promise.all([
    db.pageViewDaily.aggregate({
      where: { entityType, entityId },
      _sum: { views: true },
    }),
    db.pageView.count({ where: { entityType, entityId } }),
  ]);
  return (agg._sum.views ?? 0) + raw;
}

/** All-time views across a creator's profile + all their recipes (dashboard). */
export async function getCreatorTotalViews(creatorId: string): Promise<number> {
  const recipes = await db.recipe.findMany({ where: { authorId: creatorId }, select: { id: true } });
  const ids = recipes.map((r) => r.id);

  const [creatorDaily, creatorRaw] = await Promise.all([
    db.pageViewDaily.aggregate({ where: { entityType: "creator", entityId: creatorId }, _sum: { views: true } }),
    db.pageView.count({ where: { entityType: "creator", entityId: creatorId } }),
  ]);

  let recipeTotal = 0;
  if (ids.length) {
    const [recipeDaily, recipeRaw] = await Promise.all([
      db.pageViewDaily.aggregate({ where: { entityType: "recipe", entityId: { in: ids } }, _sum: { views: true } }),
      db.pageView.count({ where: { entityType: "recipe", entityId: { in: ids } } }),
    ]);
    recipeTotal = (recipeDaily._sum.views ?? 0) + recipeRaw;
  }

  return (creatorDaily._sum.views ?? 0) + creatorRaw + recipeTotal;
}
