/**
 * aggregate.test.ts (I4) — the pure dashboard aggregation: totals, unique
 * visitors, zero-filled daily series, top recipes, top referrers, daily
 * rollup + merge, and the empty case.
 */
import { describe, expect, it } from "vitest";

import {
  buildCreatorAnalytics,
  buildCreatorAnalyticsFromDaily,
  dateKeysRange,
  mergeCreatorAnalytics,
  rollupDay,
  type AnalyticsRow,
} from "./aggregate";

const today = new Date("2026-03-10T12:00:00.000Z");
const opts = { today, days: 5, recipeTitles: new Map([["r1", "نان"], ["r2", "کوکو"]]) };

const row = (over: Partial<AnalyticsRow>): AnalyticsRow => ({
  entityType: "recipe",
  entityId: "r1",
  day: "2026-03-10",
  sessionHash: "s1",
  referrer: "instagram.com",
  ...over,
});

describe("I4 — dateKeysRange", () => {
  it("returns the last N day-keys, oldest → newest", () => {
    const keys = dateKeysRange(today, 3);
    expect(keys).toEqual(["2026-03-08", "2026-03-09", "2026-03-10"]);
  });
});

describe("I4 — buildCreatorAnalytics", () => {
  it("13/14. totals, uniques and a zero-filled daily series", () => {
    const out = buildCreatorAnalytics(
      [
        row({ sessionHash: "a", day: "2026-03-10" }),
        row({ sessionHash: "a", day: "2026-03-10" }), // repeat visitor
        row({ sessionHash: "b", day: "2026-03-09" }),
      ],
      opts,
    );
    expect(out.totalViews).toBe(3);
    expect(out.uniqueVisitors).toBe(2);
    expect(out.viewsByDay).toHaveLength(5);
    expect(out.viewsByDay.find((d) => d.date === "2026-03-10")).toEqual({
      date: "2026-03-10",
      views: 2,
      unique: 1,
    });
    expect(out.viewsByDay.find((d) => d.date === "2026-03-08")).toEqual({
      date: "2026-03-08",
      views: 0,
      unique: 0,
    });
  });

  it("15/16. top recipes + top referrers, capped at 5", () => {
    const rows: AnalyticsRow[] = [];
    for (let i = 0; i < 7; i++) rows.push(row({ entityId: `r${i}`, sessionHash: `s${i}` }));
    rows.push(row({ entityId: "r1", sessionHash: "s1x" })); // r1 has 2
    rows.push(row({ entityId: "r1", sessionHash: "s1y" })); // r1 has 3 → top
    rows.push(row({ entityType: "creator", entityId: "c1", sessionHash: "sc" }));
    const out = buildCreatorAnalytics(rows, opts);
    expect(out.topRecipes.length).toBeLessThanOrEqual(5);
    expect(out.topRecipes[0]).toEqual({ recipeId: "r1", title: "نان", views: 3 });
    expect(out.topReferrers[0].domain).toBe("instagram.com");
  });

  it("17. empty data → zeros, never an error", () => {
    const out = buildCreatorAnalytics([], opts);
    expect(out.totalViews).toBe(0);
    expect(out.uniqueVisitors).toBe(0);
    expect(out.topRecipes).toEqual([]);
    expect(out.topReferrers).toEqual([]);
    expect(out.viewsByDay).toHaveLength(5);
    expect(out.viewsByDay.every((d) => d.views === 0)).toBe(true);
  });
});

describe("I4 — rollupDay + daily/merge", () => {
  it("rolls one day's rows into views/unique/referrers", () => {
    const out = rollupDay([
      row({ sessionHash: "a", referrer: "instagram.com" }),
      row({ sessionHash: "a", referrer: "instagram.com" }),
      row({ sessionHash: "b", referrer: null }),
    ]);
    expect(out.views).toBe(3);
    expect(out.uniqueVisitors).toBe(2);
    expect(out.topReferrers).toEqual([
      { domain: "instagram.com", count: 2 },
      { domain: "direct", count: 1 },
    ]);
  });

  it("builds + merges daily rollups with today's raw rows", () => {
    const daily = buildCreatorAnalyticsFromDaily(
      [
        {
          entityType: "recipe",
          entityId: "r1",
          day: "2026-03-09",
          views: 10,
          uniqueVisitors: 4,
          topReferrers: [{ domain: "google.com", count: 10 }],
        },
      ],
      opts,
    );
    const raw = buildCreatorAnalytics([row({ sessionHash: "x", day: "2026-03-10" })], opts);
    const merged = mergeCreatorAnalytics([daily, raw]);
    expect(merged.totalViews).toBe(11);
    expect(merged.uniqueVisitors).toBe(5);
    expect(merged.topRecipes[0]).toEqual({ recipeId: "r1", title: "نان", views: 11 });
    expect(merged.topReferrers.map((r) => r.domain).sort()).toEqual(["google.com", "instagram.com"]);
  });
});
