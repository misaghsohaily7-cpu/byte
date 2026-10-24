/**
 * referrals.test.ts (I7) — live-DB repo: code gating, referrer lookup, the
 * success trigger (via recipe approval), stats + tiers, and the daily cap.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/revalidate-content", () => ({ revalidateContent: () => [] }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { db } from "@/lib/db";
import { setApprovalStatus } from "@/lib/repositories/partners";
import {
  canReferToday,
  countReferralsToday,
  countSuccessfulReferrals,
  findReferrerByCode,
  getInfluencerReferrals,
  getOrCreateInviteCode,
  markReferralSuccess,
} from "@/lib/repositories/referrals";

const P = "rail-i7a-";

const mkUser = (suffix: string, over: Record<string, unknown> = {}) =>
  db.user.create({
    data: { email: `${P}${suffix}@test.byte`, name: suffix, ...over },
    select: { id: true },
  });

const mkRecipe = (slug: string, authorId: string) =>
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
      authorId,
      relatedRecipeIds: [],
      relatedArticleIds: [],
      relatedProductIds: [],
    },
    select: { id: true },
  });

const addPublishableVariation = async (recipeId: string) => {
  const variation = await db.recipeVariation.create({
    data: {
      recipeId,
      slug: "classic",
      nameFa: "کلاسیک",
      nameEn: "Classic",
      source: "acceptance-test",
      targetPieces: 1,
      targetWeightPerPieceG: 100,
      fermentType: "room",
      fermentHours: 0,
      fermentTempC: 22,
      measureMode: "standard",
      steps: [{ text_fa: "مواد را مخلوط کنید", text_en: "Mix the ingredients" }],
      published: true,
    },
    select: { id: true },
  });
  await db.formulaItem.create({
    data: {
      variationId: variation.id,
      ingredientId: "flour-sangak",
      bakersPct: 100,
      unit: "g",
      isFlour: true,
      isWater: false,
      order: 0,
    },
  });
};

let referrerId = "";
let unverifiedId = "";
let invitedId = "";
let noRefId = "";
let code = "";

beforeAll(async () => {
  await db.recipe.deleteMany({ where: { slug: { startsWith: P } } });
  await db.user.deleteMany({ where: { email: { startsWith: P } } });

  referrerId = (await mkUser("ref", { role: "user", creatorEnabled: true, isVerified: true, instagramHandle: "rail_i7_ref" })).id;
  unverifiedId = (await mkUser("unverified", { role: "user", creatorEnabled: true, isVerified: false, instagramHandle: "rail_i7_unver" })).id;
  noRefId = (await mkUser("noref", { role: "user" })).id;
  invitedId = (await mkUser("invited", { role: "user", referredBy: referrerId, referredAt: new Date() })).id;
});

afterAll(async () => {
  await db.recipe.deleteMany({ where: { slug: { startsWith: P } } });
  await db.user.deleteMany({ where: { email: { startsWith: P } } });
});

describe("I7 — invite code gating", () => {
  it("19. an unverified influencer cannot get an invite code", async () => {
    expect(await getOrCreateInviteCode(unverifiedId)).toBeNull();
  });

  it("generates + persists a code for a verified influencer (stable)", async () => {
    code = (await getOrCreateInviteCode(referrerId))!;
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(await getOrCreateInviteCode(referrerId)).toBe(code);
  });

  it("findReferrerByCode resolves only VERIFIED influencers", async () => {
    expect((await findReferrerByCode(code))?.id).toBe(referrerId);
    expect(await findReferrerByCode("ZZZZZZZZ")).toBeNull();
    expect(await findReferrerByCode("bad")).toBeNull();
    // a code on an unverified account is ignored
    await db.user.update({ where: { id: unverifiedId }, data: { inviteCode: "BBBB2222" } });
    expect(await findReferrerByCode("BBBB2222")).toBeNull();
  });
});

describe("I7 — referral success trigger", () => {
  it("12/13. first approved recipe marks success once; the next is a no-op", async () => {
    const r1 = await mkRecipe("recipe-1", invitedId);
    const r2 = await mkRecipe("recipe-2", invitedId);

    await addPublishableVariation(r1.id);
    await addPublishableVariation(r2.id);
    await setApprovalStatus("recipes", r1.id, "approved");
    const afterFirst = await db.user.findUnique({ where: { id: invitedId }, select: { firstRecipeApprovedAt: true } });
    expect(afterFirst?.firstRecipeApprovedAt).toBeTruthy();

    await setApprovalStatus("recipes", r2.id, "approved");
    const afterSecond = await db.user.findUnique({ where: { id: invitedId }, select: { firstRecipeApprovedAt: true } });
    expect(afterSecond?.firstRecipeApprovedAt?.getTime()).toBe(afterFirst?.firstRecipeApprovedAt?.getTime());
  });

  it("14. a user with no referrer has no action on approval", async () => {
    const r = await mkRecipe("recipe-noref", noRefId);
    expect(await markReferralSuccess(noRefId)).toBe(false);
    await addPublishableVariation(r.id);
    await setApprovalStatus("recipes", r.id, "approved");
    expect(await markReferralSuccess(noRefId)).toBe(false);
  });

  it("markReferralSuccess is idempotent", async () => {
    expect(await markReferralSuccess(invitedId)).toBe(false); // already marked above
  });
});

describe("I7 — dashboard stats + tiers", () => {
  it("15/16/18. counts + list reflect the invited users", async () => {
    const dash = await getInfluencerReferrals(referrerId);
    expect(dash.inviteCode).toBe(code);
    expect(dash.totalInvites).toBe(1);
    expect(dash.successfulInvites).toBe(1);
    expect(dash.pendingInvites).toBe(0);
    expect(dash.referrals[0].user.id).toBe(invitedId);
    expect(dash.referrals[0].status).toBe("successful");
    expect(dash.tier).toBe("none"); // 1 < 5
  });

  it("17. tier climbs with 5 successful referrals (the raw tally)", async () => {
    const five = Array.from({ length: 5 }, (_, i) => ({
      email: `${P}success-${i}@test.byte`,
      role: "user", creatorEnabled: true,
      referredBy: referrerId,
      referredAt: new Date(),
      firstRecipeApprovedAt: new Date(),
    }));
    await db.user.createMany({ data: five });
    const dash = await getInfluencerReferrals(referrerId);
    expect(dash.successfulInvites).toBeGreaterThanOrEqual(6);
    expect(dash.tier).toBe("community_builder");
  });
});

describe("I7 — anti-abuse daily cap", () => {
  it("21. counts today's referrals and enforces the cap", async () => {
    expect(await countReferralsToday(referrerId)).toBeGreaterThanOrEqual(1);
    expect(await canReferToday(referrerId)).toBe(true);

    // a fresh referrer flooded with 20 referrals TODAY is capped
    const flooded = (
      await mkUser("flooded", { role: "user", creatorEnabled: true, isVerified: true, instagramHandle: "rail_i7_flood" })
    ).id;
    await db.user.createMany({
      data: Array.from({ length: 20 }, (_, i) => ({
        email: `${P}flood-${i}@test.byte`,
        role: "user",
        referredBy: flooded,
        referredAt: new Date(),
      })),
    });
    expect(await countReferralsToday(flooded)).toBe(20);
    expect(await canReferToday(flooded)).toBe(false);
    expect(await countSuccessfulReferrals(flooded)).toBe(0);
  });
});
