/**
 * creator.test.ts (I2) — live-DB scoping, self-service profile and the
 * approval flow, exercised through the REAL route handlers with only the
 * Next runtime seams mocked (session + cache revalidation).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  session: { user: { id: "", role: "user", sver: 0 } } as {
    user: { id: string; role: string; sver: number };
  },
}));

vi.mock("next-auth", () => ({ getServerSession: async () => h.session }));
vi.mock("@/lib/revalidate-content", () => ({ revalidateContent: () => [] }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { db } from "@/lib/db";
import {
  createAdminRecipe,
  listCreatorRecipes,
  submitRecipeForApproval,
} from "@/lib/repositories/recipes";
import { setApprovalStatus } from "@/lib/repositories/partners";
import { getUserProfile } from "@/lib/repositories/users";
import { GET as GET_Recipe } from "@/app/api/admin/recipes/[id]/route";
import { PUT as PUT_CreatorProfile } from "@/app/api/admin/creator/profile/route";

const ACTOR_EMAIL = "rail-i2-actor@test.byte";
const OTHER_EMAIL = "rail-i2-other@test.byte";
const PLAIN_EMAIL = "rail-i2-plain@test.byte";
const ACTOR_HANDLE = "rail_i2_creator";

let actorId = "";
let otherId = "";
let actorRecipeId = "";
let otherRecipeId = "";
let flowRecipeId = "";

const paramsOf = (id: string) => ({ params: Promise.resolve({ id }) });
const req = (url: string) => new Request(`http://localhost${url}`);
const jsonReq = (url: string, method: string, body: unknown) =>
  new Request(`http://localhost${url}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const makeRecipe = (slug: string, authorId: string | null) =>
  db.recipe.create({
    data: {
      slug,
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
      published: false,
      statusFa: "draft",
      statusEn: "draft",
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

beforeAll(async () => {
  await db.user.deleteMany({ where: { email: { startsWith: "rail-i2-" } } });
  await db.recipe.deleteMany({ where: { slug: { startsWith: "rail-i2-" } } });

  const actor = await db.user.create({
    data: {
      email: ACTOR_EMAIL,
      name: "Rail I2 Actor",
      role: "user", creatorEnabled: true,
      instagramHandle: ACTOR_HANDLE,
      instagramFollowers: 500,
      bioFa: "creator",
      specialty: "cooking",
      isVerified: true,
    },
    select: { id: true },
  });
  actorId = actor.id;
  const other = await db.user.create({
    data: { email: OTHER_EMAIL, name: "Rail I2 Other", role: "user", creatorEnabled: true, instagramHandle: "rail_i2_other" },
    select: { id: true },
  });
  otherId = other.id;
  await db.user.create({
    data: { email: PLAIN_EMAIL, name: "Rail I2 Plain", role: "user", instagramHandle: "rail_i2_plain" },
  });

  actorRecipeId = (await makeRecipe("rail-i2-actor-recipe", actorId)).id;
  otherRecipeId = (await makeRecipe("rail-i2-other-recipe", otherId)).id;

  h.session.user.id = actorId;
  h.session.user.role = "user";
});

afterAll(async () => {
  await db.recipe.deleteMany({ where: { slug: { startsWith: "rail-i2-" } } });
  await db.user.deleteMany({ where: { email: { startsWith: "rail-i2-" } } });
});

describe("I2 — recipe scoping", () => {
  it("4. an influencer can fetch their OWN recipe", async () => {
    const res = await GET_Recipe(req(`/api/admin/recipes/${actorRecipeId}`), paramsOf(actorRecipeId));
    expect(res.status).toBe(200);
  });

  it("5. an influencer gets 404 for another author's recipe", async () => {
    const res = await GET_Recipe(req(`/api/admin/recipes/${otherRecipeId}`), paramsOf(otherRecipeId));
    expect(res.status).toBe(404);
  });

  it("6. the creator list returns only the viewer's recipes", async () => {
    const list = await listCreatorRecipes(actorId);
    expect(list.map((r) => r.id)).toContain(actorRecipeId);
    expect(list.map((r) => r.id)).not.toContain(otherRecipeId);
    expect(list.every((r) => r.slug.startsWith("rail-i2"))).toBe(true);
  });
});

describe("I2 — self-service profile", () => {
  it("12. the influencer can change their own handle + bio", async () => {
    const res = await PUT_CreatorProfile(
      jsonReq("/api/admin/creator/profile", "PUT", {
        instagramHandle: "Rail_I2_Renamed",
        bioEn: "renamed bio",
      }),
    );
    expect(res.status).toBe(200);
    const profile = await getUserProfile(actorId);
    expect(profile?.instagramHandle).toBe("rail_i2_renamed");
    expect(profile?.bioEn).toBe("renamed bio");
    // restore for later tests
    await PUT_CreatorProfile(
      jsonReq("/api/admin/creator/profile", "PUT", { instagramHandle: ACTOR_HANDLE }),
    );
  });

  it("13. the influencer CANNOT change isVerified", async () => {
    const before = (await getUserProfile(actorId))?.isVerified;
    const res = await PUT_CreatorProfile(
      jsonReq("/api/admin/creator/profile", "PUT", { instagramHandle: ACTOR_HANDLE, isVerified: !before }),
    );
    expect(res.status).toBe(200);
    expect((await getUserProfile(actorId))?.isVerified).toBe(before); // unchanged
  });

  it("14. the influencer CANNOT change instagramFollowers", async () => {
    const before = (await getUserProfile(actorId))?.instagramFollowers;
    const res = await PUT_CreatorProfile(
      jsonReq("/api/admin/creator/profile", "PUT", { instagramHandle: ACTOR_HANDLE, instagramFollowers: 999999 }),
    );
    expect(res.status).toBe(200);
    expect((await getUserProfile(actorId))?.instagramFollowers).toBe(before); // unchanged
  });

  it("15. handle uniqueness is enforced against other accounts (409)", async () => {
    const res = await PUT_CreatorProfile(
      jsonReq("/api/admin/creator/profile", "PUT", { instagramHandle: "rail_i2_plain" }),
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "handle_conflict" });
  });
});

describe("I2 — approval flow", () => {
  it("16. an influencer-created recipe carries authorId", async () => {
    const created = await createAdminRecipe({
      titleFa: "رِیل دو",
      titleEn: "Rail I2 Flow",
      verticalId: "cooking",
      slug: "rail-i2-flow",
      authorId: actorId,
    });
    flowRecipeId = created.id;
    const row = await db.recipe.findUnique({ where: { id: created.id }, select: { authorId: true, published: true, approvalStatus: true } });
    expect(row?.authorId).toBe(actorId);
    expect(row?.published).toBe(false); // starts a draft
  });

  it("17. submitting for approval moves the recipe to pending", async () => {
    expect(await submitRecipeForApproval(flowRecipeId)).toBe(true);
    const row = await db.recipe.findUnique({ where: { id: flowRecipeId }, select: { approvalStatus: true } });
    expect(row?.approvalStatus).toBe("pending");
  });

  it("18. admin approval is blocked until the persisted recipe is complete", async () => {
    await expect(setApprovalStatus("recipes", flowRecipeId, "approved")).rejects.toThrow("publish_incomplete");
    await addPublishableVariation(flowRecipeId);
    expect(await setApprovalStatus("recipes", flowRecipeId, "approved")).toBe(true);
    const row = await db.recipe.findUnique({
      where: { id: flowRecipeId },
      select: { approvalStatus: true, published: true, statusFa: true, statusEn: true },
    });
    expect(row).toEqual({ approvalStatus: "approved", published: true, statusFa: "published", statusEn: "published" });
  });
});
