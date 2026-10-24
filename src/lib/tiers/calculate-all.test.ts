/**
 * calculate-all.test.ts (I8) — the daily batch against the live DB: upgrades
 * recorded with tierUpdatedAt, downgrades after grace, no-op when unchanged,
 * and the counting rules (published-only, daily views count).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/lib/db";
import { calculateAllTiers } from "./calculate-tiers";

const P = "rail-i8-";
const past = new Date(Date.now() - 40 * 86_400_000);

const mkInfluencer = (suffix: string, over: Record<string, unknown> = {}) =>
  db.user.create({
    data: { email: `${P}${suffix}@test.byte`, name: suffix, role: "user", creatorEnabled: true, instagramHandle: `${P}${suffix}`.slice(0, 30), ...over },
    select: { id: true },
  });

const mkRecipe = (slug: string, authorId: string, published = true) =>
  db.recipe.create({
    data: {
      slug: `${P}${slug}`,
      verticalId: "cooking",
      titleFa: slug,
      titleEn: slug,
      descriptionFa: "",
      descriptionEn: "",
      storyFa: [],
      storyEn: [],
      image: "",
      difficulty: "easy",
      prepMin: 0,
      cookMin: 0,
      published,
      approvalStatus: "approved",
      authorId,
      relatedRecipeIds: [],
      relatedArticleIds: [],
      relatedProductIds: [],
    },
    select: { id: true },
  });

let newbieId = "";
let silverId = "";
let sparseId = "";
let downgradeeId = "";

beforeAll(async () => {
  await db.recipe.deleteMany({ where: { slug: { startsWith: P } } });
  await db.user.deleteMany({ where: { email: { startsWith: P } } });

  newbieId = (await mkInfluencer("newbie")).id;
  silverId = (await mkInfluencer("silver")).id;
  sparseId = (await mkInfluencer("sparse")).id;
  downgradeeId = (await mkInfluencer("downgradee", { activityTier: "gold", tierGraceUntil: past })).id;

  for (let i = 0; i < 5; i++) await mkRecipe(`silver-${i}`, silverId);
  for (let i = 0; i < 4; i++) await mkRecipe(`sparse-${i}`, sparseId);
  await mkRecipe("sparse-draft", sparseId, false); // must NOT count

  // 1000 profile views recorded today
  await db.pageViewDaily.create({
    data: { entityType: "creator", entityId: silverId, date: new Date(new Date().toISOString().slice(0, 10)), views: 1000, uniqueVisitors: 900, topReferrers: [] },
  });
});

afterAll(async () => {
  await db.pageViewDaily.deleteMany({ where: { entityId: { in: [newbieId, silverId, sparseId, downgradeeId] } } });
  await db.recipe.deleteMany({ where: { slug: { startsWith: P } } });
  await db.user.deleteMany({ where: { email: { startsWith: P } } });
});

describe("I8 — calculateAllTiers (live DB)", () => {
  it("23/24/25/26. upgrades + downgrades recorded, others unchanged", async () => {
    const result = await calculateAllTiers(new Date());
    expect(result.upgraded).toBeGreaterThanOrEqual(1);
    expect(result.downgraded).toBeGreaterThanOrEqual(1);
    expect(result.unchanged).toBeGreaterThanOrEqual(1);
  });

  it("27/29. 5 published + 1000 views → silver (with tierUpdatedAt)", async () => {
    const u = await db.user.findUnique({ where: { id: silverId }, select: { activityTier: true, tierUpdatedAt: true } });
    expect(u?.activityTier).toBe("silver");
    expect(u?.tierUpdatedAt).toBeTruthy();
  });

  it("28. drafts do not count (4 published → bronze)", async () => {
    expect((await db.user.findUnique({ where: { id: sparseId }, select: { activityTier: true } }))?.activityTier).toBe("bronze");
  });

  it("27. a brand-new influencer stays bronze", async () => {
    expect((await db.user.findUnique({ where: { id: newbieId }, select: { activityTier: true } }))?.activityTier).toBe("bronze");
  });

  it("25. a gold creator past grace with no activity downgrades", async () => {
    const u = await db.user.findUnique({ where: { id: downgradeeId }, select: { activityTier: true, tierGraceUntil: true } });
    expect(u?.activityTier).toBe("bronze");
    expect(u?.tierGraceUntil).toBeNull();
  });
});
