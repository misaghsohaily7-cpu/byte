import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getVerticals: vi.fn(),
  getTags: vi.fn(),
  queryPublicRecipesPage: vi.fn(),
  queryPublicArticlesPage: vi.fn(),
  queryPublicProductsPage: vi.fn(),
  getPublicProductBySlug: vi.fn(),
  getSiteRecipeBundle: vi.fn(),
  getSiteArticle: vi.fn(),
  getRecipeFamilyNutrition: vi.fn(),
  getRecipeCookCount: vi.fn(),
  getRecipeRatingSummary: vi.fn(),
  resolveViewer: vi.fn(),
  requireLiveMe: vi.fn(),
  listMyShopOrders: vi.fn(),
  legacyGetCart: vi.fn(),
  legacyPostCart: vi.fn(),
  legacyPostCheckout: vi.fn(),
  userFindUnique: vi.fn(),
  favoriteCount: vi.fn(),
  savedFormulaCount: vi.fn(),
  commentCount: vi.fn(),
  shopOrderCount: vi.fn(),
  cookLogCount: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/data", () => ({
  getVerticals: mocks.getVerticals,
  getTags: mocks.getTags,
  queryPublicRecipesPage: mocks.queryPublicRecipesPage,
  queryPublicArticlesPage: mocks.queryPublicArticlesPage,
  queryPublicProductsPage: mocks.queryPublicProductsPage,
  getPublicProductBySlug: mocks.getPublicProductBySlug,
}));
vi.mock("@/lib/site-content", () => ({
  getSiteRecipeBundle: mocks.getSiteRecipeBundle,
  getSiteArticle: mocks.getSiteArticle,
}));
vi.mock("@/lib/repositories/nutrition", () => ({
  getRecipeFamilyNutrition: mocks.getRecipeFamilyNutrition,
}));
vi.mock("@/lib/repositories/cook-log", () => ({
  getRecipeCookCount: mocks.getRecipeCookCount,
}));
vi.mock("@/lib/repositories/recipe-ratings", () => ({
  getRecipeRatingSummary: mocks.getRecipeRatingSummary,
}));
vi.mock("@/lib/membership", () => ({ resolveViewer: mocks.resolveViewer }));
vi.mock("@/lib/me-guard", () => ({ requireLiveMe: mocks.requireLiveMe }));
vi.mock("@/lib/repositories/shop-fulfillments", () => ({
  listMyShopOrders: mocks.listMyShopOrders,
}));
vi.mock("@/app/api/me/cart/route", () => ({
  GET: mocks.legacyGetCart,
  POST: mocks.legacyPostCart,
}));
vi.mock("@/app/api/me/shop-orders/checkout/route", () => ({
  POST: mocks.legacyPostCheckout,
}));
vi.mock("@/lib/db", () => ({
  db: {
    user: { findUnique: mocks.userFindUnique },
    favorite: { count: mocks.favoriteCount },
    savedFormula: { count: mocks.savedFormulaCount },
    comment: { count: mocks.commentCount },
    shopOrder: { count: mocks.shopOrderCount },
    cookLog: { count: mocks.cookLogCount },
  },
}));
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }));

import { GET as getWorlds } from "./worlds/route";
import { GET as getRecipes } from "./recipes/route";
import { GET as getRecipeDetail } from "./recipes/[slug]/route";
import { GET as getRecipeCook } from "./recipes/[slug]/cook/route";
import { GET as getSearch } from "./search/route";
import { GET as getArticles } from "./articles/route";
import { GET as getArticleDetail } from "./articles/[slug]/route";
import { GET as getShopProducts } from "./shop/products/route";
import { GET as getShopProductDetail } from "./shop/products/[slug]/route";
import { GET as getMe } from "./me/route";
import { GET as getMeCart, POST as postMeCart } from "./me/cart/route";
import { GET as getMeOrders } from "./me/orders/route";
import { POST as postMeCheckout } from "./me/orders/checkout/route";

describe("/api/v1 routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("GET /api/v1/recipes passes pagination/filters and sets public cache + v1 headers", async () => {
    mocks.queryPublicRecipesPage.mockResolvedValueOnce({
      items: [{ slug: "bread" }],
      total: 1,
      page: 2,
      pageSize: 10,
      totalPages: 1,
    });

    const res = await getRecipes(
      new Request("https://byte.food/api/v1/recipes?page=2&pageSize=10&vertical=bakery&sort=quickest"),
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(res.headers.get("X-API-Version")).toBe("v1");
    expect(res.headers.get("Cache-Control")).toContain("public");
    expect(res.headers.get("Vary")).toContain("Authorization");
    expect(body).toEqual({
      ok: true,
      apiVersion: "v1",
      data: { items: [{ slug: "bread" }], total: 1, page: 2, pageSize: 10, totalPages: 1 },
    });
    expect(mocks.queryPublicRecipesPage).toHaveBeenCalledWith(
      expect.objectContaining({ page: 2, pageSize: 10, vertical: "bakery", sort: "quickest" }),
    );
  });

  it("GET /api/v1/recipes?ingredient resolves viewer accessLevel and uses private cache for paid tiers", async () => {
    mocks.resolveViewer.mockResolvedValueOnce({
      userId: "u-club",
      accessLevel: "club",
      unlocked: true,
      via: "member",
    });
    mocks.queryPublicRecipesPage.mockResolvedValueOnce({
      items: [{ slug: "brioche" }],
      total: 1,
      page: 1,
      pageSize: 24,
      totalPages: 1,
    });

    const res = await getRecipes(
      new Request("https://byte.food/api/v1/recipes?ingredient=saffron"),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect(mocks.queryPublicRecipesPage).toHaveBeenCalledWith(
      expect.objectContaining({ ingredient: "saffron", accessLevel: "club" }),
    );
  });

  it("GET /api/v1/worlds optionally loads tags", async () => {
    mocks.getVerticals.mockResolvedValueOnce([{ id: "bakery" }]);
    mocks.getTags.mockResolvedValueOnce([{ slug: "sourdough" }]);

    const res = await getWorlds(new Request("https://byte.food/api/v1/worlds?includeTags=1"));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data.verticals).toEqual([{ id: "bakery" }]);
    expect(body.data.tags).toEqual([{ slug: "sourdough" }]);
  });

  it("GET /api/v1/recipes/[slug] handles 404 and private cache for authenticated members", async () => {
    mocks.resolveViewer.mockResolvedValueOnce({ userId: null, accessLevel: "public", unlocked: false, via: "anonymous" });
    mocks.getSiteRecipeBundle.mockResolvedValueOnce(null);
    mocks.getRecipeFamilyNutrition.mockResolvedValueOnce(null);
    mocks.getRecipeCookCount.mockResolvedValueOnce(0);
    mocks.getRecipeRatingSummary.mockResolvedValueOnce({ average: 0, count: 0, userRating: null });

    const missing = await getRecipeDetail(
      new Request("https://byte.food/api/v1/recipes/missing"),
      { params: Promise.resolve({ slug: "missing" }) },
    );
    expect(missing.status).toBe(404);
    expect((await missing.json()).error).toBe("not_found");

    mocks.resolveViewer.mockResolvedValueOnce({ userId: "u1", accessLevel: "club", unlocked: true, via: "member" });
    mocks.getSiteRecipeBundle.mockResolvedValueOnce({
      recipe: { slug: "sourdough" },
      ingredients: [{ id: "bread-flour" }],
      vertical: { id: "bakery" },
    });
    mocks.getRecipeFamilyNutrition.mockResolvedValueOnce({ perServing: { kcal: 240 } });
    mocks.getRecipeCookCount.mockResolvedValueOnce(7);
    mocks.getRecipeRatingSummary.mockResolvedValueOnce({ average: 4.8, count: 10, userRating: null });

    const found = await getRecipeDetail(
      new Request("https://byte.food/api/v1/recipes/sourdough"),
      { params: Promise.resolve({ slug: "sourdough" }) },
    );
    expect(found.status).toBe(200);
    expect(found.headers.get("Cache-Control")).toContain("no-store");
    const foundJson = await found.json();
    expect(foundJson.data.recipe.slug).toBe("sourdough");
    expect(foundJson.data.social).toEqual({
      cookCount: 7,
      rating: { average: 4.8, count: 10 },
    });
  });

  it("GET /api/v1/recipes/[slug]/cook blocks locked content with 403 and enriches unlocked steps", async () => {
    mocks.resolveViewer.mockResolvedValueOnce({ userId: null, accessLevel: "public", unlocked: false, via: "anonymous" });
    mocks.getSiteRecipeBundle.mockResolvedValueOnce({
      recipe: {
        slug: "brioche",
        vertical: "bakery",
        access_level: "club",
        content_locked: true,
        variations: [{ slug: "classic", access_level: "club", content_locked: true, formula: { items: [] }, steps: [] }],
      },
      ingredients: [],
      vertical: null,
    });

    const lockedRes = await getRecipeCook(
      new Request("https://byte.food/api/v1/recipes/brioche/cook"),
      { params: Promise.resolve({ slug: "brioche" }) },
    );
    const lockedJson = await lockedRes.json();
    expect(lockedRes.status).toBe(403);
    expect(lockedJson.error).toBe("subscription_required");

    mocks.resolveViewer.mockResolvedValueOnce({ userId: null, accessLevel: "public", unlocked: false, via: "anonymous" });
    mocks.getSiteRecipeBundle.mockResolvedValueOnce({
      recipe: {
        slug: "pasta",
        title_fa: "پاستا",
        title_en: "Pasta",
        vertical: "cooking",
        servings: 2,
        prep_min: 10,
        cook_min: 15,
        image: "/pasta.webp",
        variations: [
          {
            slug: "classic",
            measure_mode: "standard",
            formula: { target: { pieces: 2, weight_per_piece_g: 250 }, items: [{ ingredient: "pasta", bakers_pct: 200 }] },
            steps: [
              { text_fa: "آب را بجوشانید.", text_en: "Boil water.", mode_stage: "heat", timer_min: 5 },
              { text_fa: "مخفی", text_en: "Hidden", locked: true },
            ],
          },
        ],
      },
      ingredients: [
        { id: "pasta", name_fa: "پاستا", name_en: "Pasta", type: "grain" },
        { id: "unused", name_fa: "نامرتبط", name_en: "Unused", type: "other" },
      ],
      vertical: null,
    });

    const cookRes = await getRecipeCook(
      new Request("https://byte.food/api/v1/recipes/pasta/cook"),
      { params: Promise.resolve({ slug: "pasta" }) },
    );
    const cookJson = await cookRes.json();
    expect(cookRes.status).toBe(200);
    expect(cookJson.data.activeMode).toBe("cook");
    expect(cookJson.data.ingredients).toHaveLength(1);
    expect(cookJson.data.variation.steps).toEqual([
      expect.objectContaining({
        index: 0,
        duration_seconds: 300,
        stage_fa: "حرارت",
        stage_en: "Heat",
      }),
    ]);
  });

  it("GET /api/v1/search skips DB when query is empty and filters when provided", async () => {
    const emptyRes = await getSearch(new Request("https://byte.food/api/v1/search"));
    expect(emptyRes.status).toBe(200);
    expect(mocks.queryPublicRecipesPage).not.toHaveBeenCalled();

    mocks.queryPublicRecipesPage.mockResolvedValueOnce({ items: [{ slug: "naan" }], total: 1, page: 1, pageSize: 12, totalPages: 1 });
    const recipeRes = await getSearch(new Request("https://byte.food/api/v1/search?q=naan&type=recipes"));
    const body = await recipeRes.json();
    expect(body.data.recipes.total).toBe(1);
    expect(mocks.queryPublicArticlesPage).not.toHaveBeenCalled();
  });

  it("covers articles & shop endpoints cleanly", async () => {
    mocks.queryPublicArticlesPage.mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 24, totalPages: 1 });
    expect((await getArticles(new Request("https://byte.food/api/v1/articles"))).status).toBe(200);

    mocks.resolveViewer.mockResolvedValueOnce({ userId: null, accessLevel: "public", unlocked: false, via: "anonymous" });
    mocks.getSiteArticle.mockResolvedValueOnce(null);
    expect((await getArticleDetail(new Request("https://byte.food/api/v1/articles/x"), { params: Promise.resolve({ slug: "x" }) })).status).toBe(404);

    mocks.queryPublicProductsPage.mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 24, totalPages: 1 });
    expect((await getShopProducts(new Request("https://byte.food/api/v1/shop/products?inStock=1"))).status).toBe(200);

    mocks.getPublicProductBySlug.mockResolvedValueOnce({ slug: "scale" });
    expect((await getShopProductDetail(new Request("https://byte.food/api/v1/shop/products/scale"), { params: Promise.resolve({ slug: "scale" }) })).status).toBe(200);
  });

  it("guards /api/v1/me endpoints and wraps legacy cart/checkout responses", async () => {
    mocks.requireLiveMe.mockResolvedValueOnce({
      ok: false,
      res: NextResponse.json({ error: "unauthorized" }, { status: 401 }),
    });
    const unauth = await getMe();
    expect(unauth.status).toBe(401);
    expect(await unauth.json()).toEqual({ ok: false, apiVersion: "v1", error: "unauthorized" });

    mocks.requireLiveMe.mockResolvedValueOnce({ ok: true, userId: "u1", sver: 1 });
    mocks.userFindUnique.mockResolvedValueOnce({
      id: "u1",
      email: "a@b.c",
      username: "ali",
      name: "Ali",
      role: "user",
      smsOptOut: false,
      createdAt: new Date("2026-01-01"),
    });
    mocks.resolveViewer.mockResolvedValueOnce({ userId: "u1", accessLevel: "club", unlocked: true, via: "member" });
    mocks.favoriteCount.mockResolvedValueOnce(3);
    mocks.savedFormulaCount.mockResolvedValueOnce(2);
    mocks.commentCount.mockResolvedValueOnce(1);
    mocks.shopOrderCount.mockResolvedValueOnce(4);
    mocks.cookLogCount.mockResolvedValueOnce(5);

    const meRes = await getMe();
    const meJson = await meRes.json();
    expect(meRes.status).toBe(200);
    expect(meJson.data.user.smsOptOut).toBe(false);
    expect(meJson.data.counts).toEqual({ favorites: 3, formulas: 2, comments: 1, orders: 4, cookLogs: 5 });

    mocks.requireLiveMe.mockResolvedValueOnce({ ok: true, userId: "u1", sver: 1 });
    mocks.listMyShopOrders.mockResolvedValueOnce([{ id: "ord-1", status: "PAID" }]);
    const ordersRes = await getMeOrders();
    expect((await ordersRes.json()).data.orders).toHaveLength(1);

    mocks.legacyGetCart.mockResolvedValueOnce(NextResponse.json({ items: [] }, { status: 200 }));
    const cartRes = await getMeCart();
    expect(cartRes.status).toBe(200);
    expect(await cartRes.json()).toEqual({ ok: true, apiVersion: "v1", data: { items: [] } });

    mocks.legacyPostCart.mockResolvedValueOnce(NextResponse.json({ error: "invalid_input" }, { status: 400 }));
    const cartErr = await postMeCart(new Request("https://byte.food/api/v1/me/cart", { method: "POST" }));
    expect(cartErr.status).toBe(400);
    expect(await cartErr.json()).toEqual({ ok: false, apiVersion: "v1", error: "invalid_input" });

    mocks.legacyPostCheckout.mockResolvedValueOnce(NextResponse.json({ redirectUrl: "/pay/mock", orderRef: "ORD-1" }, { status: 200 }));
    const checkoutRes = await postMeCheckout(new Request("https://byte.food/api/v1/me/orders/checkout", { method: "POST" }));
    expect(checkoutRes.status).toBe(200);
    expect((await checkoutRes.json()).data.orderRef).toBe("ORD-1");
  });
});
