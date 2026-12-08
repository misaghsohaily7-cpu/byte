import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  readBearerFromNextHeaders: vi.fn(),
  verifyMobileAccessToken: vi.fn(),
  getLiveUser: vi.fn(),
  sessionVersionMatches: vi.fn(),
  requireLiveMe: vi.fn(),
  rateLimitAsync: vi.fn(),
  resolveViewer: vi.fn(),
  getSiteRecipeBundle: vi.fn(),
  getRecipeFamilyNutrition: vi.fn(),
  getPublicProductBySlug: vi.fn(),
  // cook-log
  listUserCookLogs: vi.fn(),
  recordUserCookLog: vi.fn(),
  syncUserCookLogs: vi.fn(),
  updateUserCookLog: vi.fn(),
  getRecipeCookCount: vi.fn(),
  // ratings
  getRecipeRatingSummary: vi.fn(),
  recipeExistsForRating: vi.fn(),
  upsertRecipeRating: vi.fn(),
  // comments
  listPublicComments: vi.fn(),
  commentTargetExists: vi.fn(),
  createComment: vi.fn(),
  // follows
  getFollowSummary: vi.fn(),
  toggleFollow: vi.fn(),
  unfollowTarget: vi.fn(),
  // coupons
  validateCouponForCheckout: vi.fn(),
  // db
  userFindUnique: vi.fn(),
  userUpdate: vi.fn(),
  favoriteCount: vi.fn(),
  savedFormulaCount: vi.fn(),
  commentCount: vi.fn(),
  shopOrderCount: vi.fn(),
  cookLogCount: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next-auth", () => ({ getServerSession: mocks.getServerSession }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/mobile-auth", () => ({
  readBearerFromNextHeaders: mocks.readBearerFromNextHeaders,
  verifyMobileAccessToken: mocks.verifyMobileAccessToken,
}));
vi.mock("@/lib/repositories/users", () => ({
  getLiveUser: mocks.getLiveUser,
  sessionVersionMatches: mocks.sessionVersionMatches,
}));
vi.mock("@/lib/me-guard", () => ({ requireLiveMe: mocks.requireLiveMe }));
vi.mock("@/lib/rate-limit", () => ({ rateLimitAsync: mocks.rateLimitAsync }));
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }));
vi.mock("@/lib/membership", () => ({ resolveViewer: mocks.resolveViewer }));
vi.mock("@/lib/site-content", () => ({
  getSiteRecipeBundle: mocks.getSiteRecipeBundle,
}));
vi.mock("@/lib/repositories/nutrition", () => ({
  getRecipeFamilyNutrition: mocks.getRecipeFamilyNutrition,
}));
vi.mock("@/data", () => ({
  getPublicProductBySlug: mocks.getPublicProductBySlug,
}));
vi.mock("@/lib/repositories/cook-log", async () => {
  const actual = await vi.importActual<typeof import("@/lib/repositories/cook-log")>(
    "@/lib/repositories/cook-log",
  );
  return {
    ...actual,
    listUserCookLogs: mocks.listUserCookLogs,
    recordUserCookLog: mocks.recordUserCookLog,
    syncUserCookLogs: mocks.syncUserCookLogs,
    updateUserCookLog: mocks.updateUserCookLog,
    getRecipeCookCount: mocks.getRecipeCookCount,
  };
});
vi.mock("@/lib/repositories/recipe-ratings", async () => {
  const actual = await vi.importActual<typeof import("@/lib/repositories/recipe-ratings")>(
    "@/lib/repositories/recipe-ratings",
  );
  return {
    ...actual,
    getRecipeRatingSummary: mocks.getRecipeRatingSummary,
    recipeExistsForRating: mocks.recipeExistsForRating,
    upsertRecipeRating: mocks.upsertRecipeRating,
  };
});
vi.mock("@/lib/repositories/comments", async () => {
  const actual = await vi.importActual<typeof import("@/lib/repositories/comments")>(
    "@/lib/repositories/comments",
  );
  return {
    ...actual,
    listPublicComments: mocks.listPublicComments,
    commentTargetExists: mocks.commentTargetExists,
    createComment: mocks.createComment,
  };
});
vi.mock("@/lib/repositories/follows", async () => {
  const actual = await vi.importActual<typeof import("@/lib/repositories/follows")>(
    "@/lib/repositories/follows",
  );
  return {
    ...actual,
    getFollowSummary: mocks.getFollowSummary,
    toggleFollow: mocks.toggleFollow,
    unfollowTarget: mocks.unfollowTarget,
  };
});
vi.mock("@/lib/repositories/coupons", () => ({
  validateCouponForCheckout: mocks.validateCouponForCheckout,
}));
vi.mock("@/lib/db", () => ({
  db: {
    user: { findUnique: mocks.userFindUnique, update: mocks.userUpdate },
    favorite: { count: mocks.favoriteCount },
    savedFormula: { count: mocks.savedFormulaCount },
    comment: { count: mocks.commentCount },
    shopOrder: { count: mocks.shopOrderCount },
    cookLog: { count: mocks.cookLogCount },
  },
}));

import { GET as getMe } from "./me/route";
import { GET as getRecipeDetail } from "./recipes/[slug]/route";
import { GET as getRecipeRatings, POST as postRecipeRating } from "./recipes/[slug]/ratings/route";
import { GET as getComments, POST as postComment } from "./comments/route";
import {
  GET as getCookLog,
  PATCH as patchCookLog,
  POST as postCookLog,
} from "./me/cook-log/route";
import {
  GET as getSmsPreferences,
  PATCH as patchSmsPreferences,
} from "./me/sms-preferences/route";
import {
  DELETE as deleteFollow,
  GET as getFollow,
  POST as postFollow,
} from "./follows/route";
import { POST as postValidateCoupon } from "./coupons/validate/route";
import { GET as getShopProductDetail } from "./shop/products/[slug]/route";

function unauthGate() {
  return {
    ok: false as const,
    res: NextResponse.json({ error: "unauthorized" }, { status: 401 }),
  };
}

describe("Phase 5 /api/v1 mobile feature parity contracts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rateLimitAsync.mockResolvedValue(true);
    mocks.getServerSession.mockResolvedValue(null);
    mocks.readBearerFromNextHeaders.mockResolvedValue({ present: false });
  });

  describe("Enriched /api/v1/me, /api/v1/recipes/[slug], and /api/v1/shop/products/[slug]", () => {
    it("GET /api/v1/me returns smsOptOut on user and cookLogs in counts", async () => {
      mocks.requireLiveMe.mockResolvedValueOnce({ ok: true, userId: "u-1", sver: 2 });
      mocks.userFindUnique.mockResolvedValueOnce({
        id: "u-1",
        email: "baker@byte.food",
        username: "baker",
        name: "Sourdough Baker",
        role: "user",
        accountCode: "USR-001",
        creatorEnabled: false,
        smsOptOut: true,
        createdAt: new Date("2026-01-02T00:00:00Z"),
        partner: null,
      });
      mocks.resolveViewer.mockResolvedValueOnce({
        userId: "u-1",
        accessLevel: "club",
        unlocked: true,
        via: "member",
      });
      mocks.favoriteCount.mockResolvedValueOnce(4);
      mocks.savedFormulaCount.mockResolvedValueOnce(3);
      mocks.commentCount.mockResolvedValueOnce(2);
      mocks.shopOrderCount.mockResolvedValueOnce(1);
      mocks.cookLogCount.mockResolvedValueOnce(9);

      const res = await getMe();
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(res.headers.get("X-API-Version")).toBe("v1");
      expect(res.headers.get("Cache-Control")).toContain("no-store");
      expect(body.ok).toBe(true);
      expect(body.apiVersion).toBe("v1");
      expect(body.data.user.smsOptOut).toBe(true);
      expect(body.data.counts).toEqual({
        favorites: 4,
        formulas: 3,
        comments: 2,
        orders: 1,
        cookLogs: 9,
      });
    });

    it("GET /api/v1/recipes/[slug] includes public social aggregates and never leaks userRating", async () => {
      mocks.resolveViewer.mockResolvedValueOnce({
        userId: null,
        accessLevel: "public",
        unlocked: false,
        via: "anonymous",
      });
      mocks.getSiteRecipeBundle.mockResolvedValueOnce({
        recipe: { slug: "country-loaf" },
        ingredients: [{ id: "bread-flour" }],
        vertical: { id: "bakery" },
      });
      mocks.getRecipeFamilyNutrition.mockResolvedValueOnce(null);
      mocks.getRecipeCookCount.mockResolvedValueOnce(23);
      mocks.getRecipeRatingSummary.mockResolvedValueOnce({
        average: 4.75,
        count: 16,
        userRating: { stars: 5, reviewNote: "private-note", photoUrl: null },
      });

      const res = await getRecipeDetail(
        new Request("https://byte.food/api/v1/recipes/country-loaf"),
        { params: Promise.resolve({ slug: "country-loaf" }) },
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(res.headers.get("X-API-Version")).toBe("v1");
      expect(res.headers.get("Cache-Control")).toContain("public");
      expect(mocks.getRecipeRatingSummary).toHaveBeenCalledWith("country-loaf");
      expect(body).toEqual({
        ok: true,
        apiVersion: "v1",
        data: {
          recipe: { slug: "country-loaf" },
          ingredients: [{ id: "bread-flour" }],
          vertical: { id: "bakery" },
          nutrition: null,
          social: {
            cookCount: 23,
            rating: { average: 4.75, count: 16 },
          },
        },
      });
      expect(body.data.social.rating).not.toHaveProperty("userRating");
    });

    it("GET /api/v1/shop/products/[slug] returns active variants inside the v1 envelope", async () => {
      mocks.getPublicProductBySlug.mockResolvedValueOnce({
        id: "prod-1",
        slug: "digital-scale",
        name_fa: "ترازو دیجیتال",
        name_en: "Digital Scale",
        in_stock: true,
        variants: [
          {
            id: "var-500g",
            name_fa: "مدل ۵۰۰ گرمی",
            name_en: "500g",
            sku: "SC-500",
            price_toman: "1200000",
            in_stock: true,
            stock_quantity: 8,
          },
        ],
      });

      const res = await getShopProductDetail(
        new Request("https://byte.food/api/v1/shop/products/digital-scale"),
        { params: Promise.resolve({ slug: "digital-scale" }) },
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(res.headers.get("X-API-Version")).toBe("v1");
      expect(body.ok).toBe(true);
      expect(body.apiVersion).toBe("v1");
      expect(body.data.product.variants).toEqual([
        expect.objectContaining({ id: "var-500g", sku: "SC-500", in_stock: true }),
      ]);
    });
  });

  describe("Unauthenticated 401 contract on protected /api/v1 mutations and private endpoints", () => {
    it("returns 401 v1 error envelopes with X-API-Version: v1 for all protected endpoints", async () => {
      mocks.requireLiveMe.mockImplementation(async () => unauthGate());

      const responses = await Promise.all([
        getCookLog(new Request("https://byte.food/api/v1/me/cook-log")),
        postCookLog(
          new Request("https://byte.food/api/v1/me/cook-log", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ recipeSlug: "sourdough", variationSlug: "classic", titleFa: "نان" }),
          }),
        ),
        patchCookLog(
          new Request("https://byte.food/api/v1/me/cook-log", {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ id: "cl-1", note: "great" }),
          }),
        ),
        getSmsPreferences(),
        patchSmsPreferences(
          new Request("https://byte.food/api/v1/me/sms-preferences", {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ smsOptOut: true }),
          }),
        ),
        postFollow(
          new Request("https://byte.food/api/v1/follows", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ targetType: "creator", targetId: "chef-ali" }),
          }),
        ),
        deleteFollow(
          new Request("https://byte.food/api/v1/follows?targetType=creator&targetId=chef-ali", {
            method: "DELETE",
          }),
        ),
        postRecipeRating(
          new Request("https://byte.food/api/v1/recipes/sourdough/ratings", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ variationSlug: "classic", stars: 5 }),
          }),
          { params: Promise.resolve({ slug: "sourdough" }) },
        ),
        postComment(
          new Request("https://byte.food/api/v1/comments", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ contentType: "variation", contentId: "v-1", text: "عالی بود" }),
          }),
        ),
      ]);

      for (const res of responses) {
        expect(res.status).toBe(401);
        expect(res.headers.get("X-API-Version")).toBe("v1");
        expect(await res.json()).toEqual({
          ok: false,
          apiVersion: "v1",
          error: "unauthorized",
        });
      }
    });
  });

  describe("/api/v1/recipes/[slug]/ratings", () => {
    it("GET returns aggregate ratings + cookCount wrapped in v1 envelope", async () => {
      mocks.getRecipeRatingSummary.mockResolvedValueOnce({
        average: 4.5,
        count: 8,
        userRating: null,
      });
      mocks.getRecipeCookCount.mockResolvedValueOnce(14);

      const res = await getRecipeRatings(
        new Request("https://byte.food/api/v1/recipes/sourdough/ratings?variation=classic"),
        { params: Promise.resolve({ slug: "sourdough" }) },
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(res.headers.get("X-API-Version")).toBe("v1");
      expect(body).toEqual({
        ok: true,
        apiVersion: "v1",
        data: { average: 4.5, count: 8, userRating: null, cookCount: 14 },
      });
    });

    it("POST upserts rating for authenticated user and wraps 200 payload in v1 envelope", async () => {
      mocks.requireLiveMe.mockResolvedValueOnce({ ok: true, userId: "u-1", sver: 1 });
      mocks.recipeExistsForRating.mockResolvedValueOnce(true);
      mocks.upsertRecipeRating.mockResolvedValueOnce({
        rating: {
          id: "rat-1",
          recipeSlug: "sourdough",
          variationSlug: "classic",
          stars: 5,
          reviewNote: "Crisp crust",
          photoUrl: null,
          updatedAt: "2026-04-01T10:00:00.000Z",
        },
        average: 4.6,
        count: 9,
      });

      const res = await postRecipeRating(
        new Request("https://byte.food/api/v1/recipes/sourdough/ratings", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ variationSlug: "classic", stars: 5, reviewNote: "Crisp crust" }),
        }),
        { params: Promise.resolve({ slug: "sourdough" }) },
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(res.headers.get("X-API-Version")).toBe("v1");
      expect(body.ok).toBe(true);
      expect(body.apiVersion).toBe("v1");
      expect(body.data.average).toBe(4.6);
      expect(body.data.count).toBe(9);
      expect(body.data.rating.stars).toBe(5);
    });
  });

  describe("/api/v1/comments", () => {
    it("GET lists public comments and POST creates a comment with 201 in v1 envelope", async () => {
      mocks.listPublicComments.mockResolvedValueOnce([
        { id: "c-1", text: "خوشمزه شد", parentId: null, photoUrl: null },
      ]);

      const getRes = await getComments(
        new Request("https://byte.food/api/v1/comments?contentType=variation&contentId=var-1"),
      );
      expect(getRes.status).toBe(200);
      expect(getRes.headers.get("X-API-Version")).toBe("v1");
      expect(await getRes.json()).toEqual({
        ok: true,
        apiVersion: "v1",
        data: {
          comments: [{ id: "c-1", text: "خوشمزه شد", parentId: null, photoUrl: null }],
        },
      });

      mocks.requireLiveMe.mockResolvedValueOnce({ ok: true, userId: "u-1", sver: 1 });
      mocks.commentTargetExists.mockResolvedValueOnce(true);
      mocks.createComment.mockResolvedValueOnce({ ok: true, id: "c-2", status: "published" });

      const postRes = await postComment(
        new Request("https://byte.food/api/v1/comments", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ contentType: "variation", contentId: "var-1", text: "عالی بود" }),
        }),
      );
      expect(postRes.status).toBe(201);
      expect(postRes.headers.get("X-API-Version")).toBe("v1");
      expect(await postRes.json()).toEqual({
        ok: true,
        apiVersion: "v1",
        data: { ok: true, id: "c-2", status: "published" },
      });
    });
  });

  describe("/api/v1/me/cook-log", () => {
    it("supports GET (200), POST (201), and PATCH (200) with v1 envelope", async () => {
      const sampleLog = {
        id: "cl-1",
        recipeSlug: "sourdough",
        variationSlug: "classic",
        titleFa: "نان خمیرترش",
        titleEn: "Sourdough",
        variationFa: "کلاسیک",
        variationEn: "Classic",
        vertical: "bakery",
        note: "Great oven spring",
        photoUrl: null,
        cookedAt: "2026-04-01T10:00:00.000Z",
        createdAt: "2026-04-01T10:00:00.000Z",
      };

      mocks.requireLiveMe.mockResolvedValue({ ok: true, userId: "u-1", sver: 1 });
      mocks.listUserCookLogs.mockResolvedValueOnce([sampleLog]);
      mocks.recordUserCookLog.mockResolvedValueOnce(sampleLog);
      mocks.updateUserCookLog.mockResolvedValueOnce({ ...sampleLog, note: "Updated note" });

      const getRes = await getCookLog(new Request("https://byte.food/api/v1/me/cook-log?limit=10"));
      expect(getRes.status).toBe(200);
      expect(getRes.headers.get("X-API-Version")).toBe("v1");
      expect(await getRes.json()).toEqual({
        ok: true,
        apiVersion: "v1",
        data: { logs: [sampleLog] },
      });

      const postRes = await postCookLog(
        new Request("https://byte.food/api/v1/me/cook-log", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            recipeSlug: "sourdough",
            variationSlug: "classic",
            titleFa: "نان خمیرترش",
          }),
        }),
      );
      expect(postRes.status).toBe(201);
      expect(postRes.headers.get("X-API-Version")).toBe("v1");
      expect((await postRes.json()).data.entry.id).toBe("cl-1");

      const patchRes = await patchCookLog(
        new Request("https://byte.food/api/v1/me/cook-log", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: "cl-1", note: "Updated note" }),
        }),
      );
      expect(patchRes.status).toBe(200);
      expect(patchRes.headers.get("X-API-Version")).toBe("v1");
      expect((await patchRes.json()).data.entry.note).toBe("Updated note");
    });
  });

  describe("/api/v1/me/sms-preferences", () => {
    it("supports GET and PATCH wrapped in v1 envelope", async () => {
      mocks.requireLiveMe.mockResolvedValue({ ok: true, userId: "u-1", sver: 1 });
      mocks.userFindUnique.mockResolvedValueOnce({ smsOptOut: false });
      mocks.userUpdate.mockResolvedValueOnce({ smsOptOut: true });

      const getRes = await getSmsPreferences();
      expect(getRes.status).toBe(200);
      expect(getRes.headers.get("X-API-Version")).toBe("v1");
      expect(await getRes.json()).toEqual({
        ok: true,
        apiVersion: "v1",
        data: { smsOptOut: false },
      });

      const patchRes = await patchSmsPreferences(
        new Request("https://byte.food/api/v1/me/sms-preferences", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ smsOptOut: true }),
        }),
      );
      expect(patchRes.status).toBe(200);
      expect(patchRes.headers.get("X-API-Version")).toBe("v1");
      expect(await patchRes.json()).toEqual({
        ok: true,
        apiVersion: "v1",
        data: { ok: true, smsOptOut: true },
      });
    });
  });

  describe("/api/v1/follows", () => {
    it("supports GET, POST, and DELETE wrapped in v1 envelope", async () => {
      mocks.getFollowSummary.mockResolvedValueOnce({ count: 12, following: false });

      const getRes = await getFollow(
        new Request("https://byte.food/api/v1/follows?targetType=creator&targetId=chef-ali"),
      );
      expect(getRes.status).toBe(200);
      expect(getRes.headers.get("X-API-Version")).toBe("v1");
      expect(await getRes.json()).toEqual({
        ok: true,
        apiVersion: "v1",
        data: { count: 12, following: false },
      });

      mocks.requireLiveMe.mockResolvedValue({ ok: true, userId: "u-1", sver: 1 });
      mocks.toggleFollow.mockResolvedValueOnce({ ok: true, following: true, count: 13 });
      mocks.unfollowTarget.mockResolvedValueOnce({ ok: true, following: false, count: 12 });

      const postRes = await postFollow(
        new Request("https://byte.food/api/v1/follows", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ targetType: "creator", targetId: "chef-ali" }),
        }),
      );
      expect(postRes.status).toBe(200);
      expect(postRes.headers.get("X-API-Version")).toBe("v1");
      expect(await postRes.json()).toEqual({
        ok: true,
        apiVersion: "v1",
        data: { ok: true, following: true, count: 13 },
      });

      const delRes = await deleteFollow(
        new Request("https://byte.food/api/v1/follows?targetType=creator&targetId=chef-ali", {
          method: "DELETE",
        }),
      );
      expect(delRes.status).toBe(200);
      expect(delRes.headers.get("X-API-Version")).toBe("v1");
      expect(await delRes.json()).toEqual({
        ok: true,
        apiVersion: "v1",
        data: { ok: true, following: false, count: 12 },
      });
    });
  });

  describe("/api/v1/coupons/validate", () => {
    it("POST validates coupon and wraps valid + error responses in v1 envelope", async () => {
      mocks.validateCouponForCheckout.mockResolvedValueOnce({
        valid: true,
        coupon: { code: "BYTE20" },
        discountToman: BigInt(40000),
        labelFa: "۲۰٪ تخفیف",
        labelEn: "20% off",
      });

      const okRes = await postValidateCoupon(
        new Request("https://byte.food/api/v1/coupons/validate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ code: "BYTE20", scope: "shop", subtotalToman: 200000 }),
        }),
      );
      expect(okRes.status).toBe(200);
      expect(okRes.headers.get("X-API-Version")).toBe("v1");
      expect(await okRes.json()).toEqual({
        ok: true,
        apiVersion: "v1",
        data: {
          valid: true,
          code: "BYTE20",
          discountToman: "40000",
          labelFa: "۲۰٪ تخفیف",
          labelEn: "20% off",
        },
      });

      const badRes = await postValidateCoupon(
        new Request("https://byte.food/api/v1/coupons/validate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ code: "", scope: "shop", subtotalToman: -1 }),
        }),
      );
      expect(badRes.status).toBe(400);
      expect(badRes.headers.get("X-API-Version")).toBe("v1");
      expect(await badRes.json()).toEqual({
        ok: false,
        apiVersion: "v1",
        error: "invalid_input",
      });
    });
  });
});
