/**
 * aggregate.ts (I4) — PURE aggregation for the analytics dashboard. Turns raw
 * (or rolled-up) view rows into the creator report shape. No DB, no React.
 *
 * Rows are already SCOPED by the repository (creator entity + that creator's
 * recipe entities); this module only tallies them.
 */
import { utcDateKey } from "./track";

export type AnalyticsRow = {
  entityType: string;
  entityId: string;
  /** "YYYY-MM-DD" (UTC) */
  day: string;
  sessionHash: string;
  referrer: string | null;
};

export type CreatorAnalytics = {
  totalViews: number;
  uniqueVisitors: number;
  viewsByDay: { date: string; views: number; unique: number }[];
  topRecipes: { recipeId: string; title: string; views: number }[];
  topReferrers: { domain: string; count: number }[];
};

/** the last `days` UTC day-keys ending at `today`, oldest → newest. */
export function dateKeysRange(today: Date, days: number): string[] {
  const keys: string[] = [];
  const base = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  for (let i = days - 1; i >= 0; i--) {
    keys.push(new Date(base - i * 86_400_000).toISOString().slice(0, 10));
  }
  return keys;
}

/** Roll one day's rows into the durable PageViewDaily shape. */
export function rollupDay(rows: readonly AnalyticsRow[]): {
  views: number;
  uniqueVisitors: number;
  topReferrers: { domain: string; count: number }[];
} {
  const sessions = new Set<string>();
  const referrers = new Map<string, number>();
  for (const r of rows) {
    sessions.add(r.sessionHash);
    const domain = r.referrer?.trim() || "direct";
    referrers.set(domain, (referrers.get(domain) ?? 0) + 1);
  }
  return {
    views: rows.length,
    uniqueVisitors: sessions.size,
    topReferrers: [...referrers.entries()]
      .map(([domain, count]) => ({ domain, count }))
      .sort((a, b) => b.count - a.count),
  };
}

/**
 * Build the full creator report: totals, a zero-filled daily series (chart),
 * top recipes (resolved to titles) and top referrers.
 */
export function buildCreatorAnalytics(
  rows: readonly AnalyticsRow[],
  opts: {
    today: Date;
    days: number;
    /** recipeId → display title (FA preferred) for the top-recipes list */
    recipeTitles: Map<string, string>;
    topN?: number;
  },
): CreatorAnalytics {
  const topN = opts.topN ?? 5;
  const entityDays = new Map<string, { day: string; views: number; sessions: Set<string> }>();
  const perRecipe = new Map<string, number>();
  const perReferrer = new Map<string, number>();

  for (const r of rows) {
    const entityDayKey = `${r.entityType}|${r.entityId}|${r.day}`;
    const d = entityDays.get(entityDayKey) ?? { day: r.day, views: 0, sessions: new Set<string>() };
    d.views += 1;
    d.sessions.add(r.sessionHash);
    entityDays.set(entityDayKey, d);

    if (r.entityType === "recipe") {
      perRecipe.set(r.entityId, (perRecipe.get(r.entityId) ?? 0) + 1);
    }
    const domain = r.referrer?.trim() || "direct";
    perReferrer.set(domain, (perReferrer.get(domain) ?? 0) + 1);
  }

  // The rollup stores unique visitors per entity and UTC day. Keep the raw
  // report on the same contract instead of deduplicating across entities.
  // Consequently this dashboard metric is a sum of content-day uniques, not
  // a count of distinct people across the creator's whole catalogue.
  const perDay = new Map<string, { views: number; unique: number }>();
  let uniqueVisitors = 0;
  for (const entityDay of entityDays.values()) {
    const unique = entityDay.sessions.size;
    uniqueVisitors += unique;
    const day = perDay.get(entityDay.day) ?? { views: 0, unique: 0 };
    day.views += entityDay.views;
    day.unique += unique;
    perDay.set(entityDay.day, day);
  }

  const viewsByDay = dateKeysRange(opts.today, opts.days).map((date) => {
    const d = perDay.get(date);
    return { date, views: d?.views ?? 0, unique: d?.unique ?? 0 };
  });

  const topRecipes = [...perRecipe.entries()]
    .map(([recipeId, views]) => ({ recipeId, title: opts.recipeTitles.get(recipeId) ?? recipeId, views }))
    .sort((a, b) => b.views - a.views || a.recipeId.localeCompare(b.recipeId))
    .slice(0, topN);

  const topReferrers = [...perReferrer.entries()]
    .map(([domain, count]) => ({ domain, count }))
    .sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain))
    .slice(0, topN);

  return {
    totalViews: rows.length,
    uniqueVisitors,
    viewsByDay,
    topRecipes,
    topReferrers,
  };
}

/** Convenience for the aggregation job: group rows by day-key. */
export function groupRowsByDay(rows: readonly AnalyticsRow[]): Map<string, AnalyticsRow[]> {
  const byDay = new Map<string, AnalyticsRow[]>();
  for (const r of rows) {
    const list = byDay.get(r.day) ?? [];
    list.push(r);
    byDay.set(r.day, list);
  }
  return byDay;
}

/* ------------------------------------------------------------------ */
/* PageViewDaily rollups (the durable store for aggregated days)       */
/* ------------------------------------------------------------------ */

export type DailyAggRow = {
  entityType: string;
  entityId: string;
  day: string;
  views: number;
  uniqueVisitors: number;
  topReferrers: { domain: string; count: number }[];
};

/** Build the report from PageViewDaily rollups (no session hashes needed). */
export function buildCreatorAnalyticsFromDaily(
  rows: readonly DailyAggRow[],
  opts: { today: Date; days: number; recipeTitles: Map<string, string>; topN?: number },
): CreatorAnalytics {
  const topN = opts.topN ?? 5;
  const perDay = new Map<string, { views: number; unique: number }>();
  const perRecipe = new Map<string, number>();
  const perReferrer = new Map<string, number>();
  let totalViews = 0;
  let uniqueVisitors = 0;

  for (const r of rows) {
    totalViews += r.views;
    uniqueVisitors += r.uniqueVisitors; // daily-rotated hashes → safe to sum
    const d = perDay.get(r.day) ?? { views: 0, unique: 0 };
    d.views += r.views;
    d.unique += r.uniqueVisitors;
    perDay.set(r.day, d);
    if (r.entityType === "recipe") perRecipe.set(r.entityId, (perRecipe.get(r.entityId) ?? 0) + r.views);
    for (const ref of r.topReferrers ?? []) {
      perReferrer.set(ref.domain, (perReferrer.get(ref.domain) ?? 0) + ref.count);
    }
  }

  return {
    totalViews,
    uniqueVisitors,
    viewsByDay: dateKeysRange(opts.today, opts.days).map((date) => ({
      date,
      views: perDay.get(date)?.views ?? 0,
      unique: perDay.get(date)?.unique ?? 0,
    })),
    topRecipes: [...perRecipe.entries()]
      .map(([recipeId, views]) => ({ recipeId, title: opts.recipeTitles.get(recipeId) ?? recipeId, views }))
      .sort((a, b) => b.views - a.views || a.recipeId.localeCompare(b.recipeId))
      .slice(0, topN),
    topReferrers: [...perReferrer.entries()]
      .map(([domain, count]) => ({ domain, count }))
      .sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain))
      .slice(0, topN),
  };
}

/** Merge reports from disjoint sources (daily rollups + today's raw rows). */
export function mergeCreatorAnalytics(parts: readonly CreatorAnalytics[]): CreatorAnalytics {
  const byDay = new Map<string, { views: number; unique: number }>();
  const perRecipe = new Map<string, { title: string; views: number }>();
  const perReferrer = new Map<string, number>();
  let totalViews = 0;
  let uniqueVisitors = 0;

  for (const p of parts) {
    totalViews += p.totalViews;
    uniqueVisitors += p.uniqueVisitors; // hashes rotate daily → disjoint
    for (const d of p.viewsByDay) {
      const cur = byDay.get(d.date) ?? { views: 0, unique: 0 };
      cur.views += d.views;
      cur.unique += d.unique;
      byDay.set(d.date, cur);
    }
    for (const r of p.topRecipes) {
      const cur = perRecipe.get(r.recipeId) ?? { title: r.title, views: 0 };
      cur.views += r.views;
      perRecipe.set(r.recipeId, cur);
    }
    for (const r of p.topReferrers) perReferrer.set(r.domain, (perReferrer.get(r.domain) ?? 0) + r.count);
  }

  return {
    totalViews,
    uniqueVisitors,
    viewsByDay: [...byDay.entries()]
      .map(([date, v]) => ({ date, views: v.views, unique: v.unique }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    topRecipes: [...perRecipe.entries()]
      .map(([recipeId, v]) => ({ recipeId, title: v.title, views: v.views }))
      .sort((a, b) => b.views - a.views || a.recipeId.localeCompare(b.recipeId))
      .slice(0, 5),
    topReferrers: [...perReferrer.entries()]
      .map(([domain, count]) => ({ domain, count }))
      .sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain))
      .slice(0, 5),
  };
}

/** A Date's day-key, re-exported so callers need one import. */
export { utcDateKey };
