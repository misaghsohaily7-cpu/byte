/**
 * analytics.test.ts (I4) — live-DB repository: creator report merges daily
 * rollups + today's raw rows; empty data returns zeros; entity totals sum.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/lib/db";
import { getCreatorAnalytics, getEntityTotalViews } from "./analytics";
import { utcDayDate } from "@/lib/analytics/track";

const EMAIL = "rail-i4-repo@test.byte";
let creatorId = "";
let r1 = "";
let r2 = "";

const day = (offset: number) => utcDayDate(new Date(Date.now() - offset * 86_400_000));

beforeAll(async () => {
  await db.user.deleteMany({ where: { email: EMAIL } });
  await db.recipe.deleteMany({ where: { slug: { startsWith: "rail-i4-repo" } } });
  const u = await db.user.create({
    data: { email: EMAIL, name: "Rail I4 Repo", role: "user", creatorEnabled: true, instagramHandle: "rail_i4_repo" },
    select: { id: true },
  });
  creatorId = u.id;
  const mk = (slug: string, title: string) =>
    db.recipe.create({
      data: {
        slug,
        verticalId: "cooking",
        titleFa: title,
        titleEn: slug,
        descriptionFa: "",
        descriptionEn: "",
        storyFa: [],
        storyEn: [],
        image: "",
        difficulty: "easy",
        prepMin: 0,
        cookMin: 0,
        authorId: creatorId,
        relatedRecipeIds: [],
        relatedArticleIds: [],
        relatedProductIds: [],
      },
      select: { id: true },
    });
  r1 = (await mk("rail-i4-repo-nan", "نان")).id;
  r2 = (await mk("rail-i4-repo-kuku", "کوکو")).id;

  // yesterday's durable rollup for r1
  await db.pageViewDaily.create({
    data: {
      entityType: "recipe",
      entityId: r1,
      date: day(1),
      views: 10,
      uniqueVisitors: 4,
      topReferrers: [{ domain: "google.com", count: 10 }],
    },
  });
  // today's raw rows (creator + r1), not yet aggregated
  await db.pageView.createMany({
    data: [
      { entityType: "creator", entityId: creatorId, date: day(0), hour: 9, referrer: "instagram.com", sessionHash: "a" },
      { entityType: "creator", entityId: creatorId, date: day(0), hour: 9, referrer: "instagram.com", sessionHash: "b" },
      { entityType: "recipe", entityId: r1, date: day(0), hour: 10, referrer: "instagram.com", sessionHash: "a" },
      { entityType: "recipe", entityId: r2, date: day(0), hour: 10, referrer: null, sessionHash: "c" },
    ],
  });
});

afterAll(async () => {
  await db.pageView.deleteMany({ where: { entityId: { in: [creatorId, r1, r2] } } });
  await db.pageViewDaily.deleteMany({ where: { entityId: { in: [creatorId, r1, r2] } } });
  await db.recipe.deleteMany({ where: { slug: { startsWith: "rail-i4-repo" } } });
  await db.user.deleteMany({ where: { email: EMAIL } });
});

describe("I4 — getCreatorAnalytics (live DB)", () => {
  it("13/14/15/16. merges daily + raw into totals, series, recipes, referrers", async () => {
    const report = await getCreatorAnalytics(creatorId, 30);
    expect(report.totalViews).toBe(14); // 10 daily + 4 raw
    // Daily unique counts are per content entity, so the same session on the
    // creator page and a recipe is counted once in each entity's daily row.
    expect(report.uniqueVisitors).toBe(8); // 4 daily + 4 entity-day uniques
    expect(report.viewsByDay).toHaveLength(30);
    expect(report.viewsByDay.at(-1)?.views).toBe(4); // today
    const nan = report.topRecipes.find((r) => r.recipeId === r1);
    expect(nan?.views).toBe(11); // 10 + 1
    expect(nan?.title).toBe("نان");
    expect(report.topReferrers.map((r) => r.domain)).toContain("instagram.com");
    expect(report.topReferrers.find((r) => r.domain === "google.com")?.count).toBe(10);
  });

  it("17. an unknown creator returns zeros, not an error", async () => {
    const report = await getCreatorAnalytics("no-such-creator", 7);
    expect(report.totalViews).toBe(0);
    expect(report.uniqueVisitors).toBe(0);
    expect(report.topRecipes).toEqual([]);
    expect(report.viewsByDay).toHaveLength(7);
  });
});

describe("I4 — getEntityTotalViews (live DB)", () => {
  it("sums durable rollups + raw rows", async () => {
    expect(await getEntityTotalViews("recipe", r1)).toBe(11); // 10 daily + 1 raw
    expect(await getEntityTotalViews("creator", creatorId)).toBe(2);
    expect(await getEntityTotalViews("recipe", r2)).toBe(1);
  });
});
