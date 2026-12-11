import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { applyShopCartRequest, getMyShopCart, ShopCartError } from "./shop-cart";
import { createShopOrderDraft } from "./shop-orders";
import { GET, POST } from "@/app/api/me/cart/route";
import { POST as CartStatusPOST } from "@/app/api/shop/cart-status/route";

const auth = vi.hoisted(() => ({ userId: "", accessLevel: "public" }));
vi.mock("@/lib/me-guard", () => ({
  requireLiveMe: vi.fn(async () => ({ ok: true, userId: auth.userId, sver: 0 })),
}));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: vi.fn(() => true), rateLimitAsync: vi.fn(async () => true) }));
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }));

const viewerId = randomUUID();
const suffix = randomUUID();
const productSlug = `bw050-cart-${suffix}`;
let productId = "";

vi.mock("@/lib/membership", () => ({
  resolveViewer: vi.fn(async () => ({ userId: auth.userId, accessLevel: auth.accessLevel })),
}));

beforeAll(async () => {
  auth.userId = viewerId;
  await db.user.create({ data: { id: viewerId, email: `bw050-${suffix}@byte.test` } });
  const product = await db.product.create({ data: {
    slug: productSlug,
    nameFa: "محصول آزمایشی سبد",
    nameEn: "Cart integration fixture",
    blurbFa: "متن آزمایشی",
    blurbEn: "Test fixture",
    relatedRecipeIds: [],
    relatedArticleIds: [],
    relatedProductIds: [],
    priceAmountToman: BigInt(450_000),
  } });
  productId = product.id;
});

afterEach(() => {
  auth.accessLevel = "public";
});

beforeEach(async () => {
  await db.shopCart.deleteMany({ where: { userId: viewerId } });
  await db.product.update({ where: { id: productId }, data: {
    inStock: true,
    isPro: false,
    priceAmountToman: BigInt(450_000),
  } });
});

afterAll(async () => {
  await db.shopOrder.deleteMany({ where: { userId: viewerId } });
  await db.shopCart.deleteMany({ where: { userId: viewerId } });
  if (productId) await db.product.deleteMany({ where: { id: productId } });
  await db.user.deleteMany({ where: { id: viewerId } });
});

describe("account cart on isolated PostgreSQL", () => {
  it("serializes concurrent additions and makes duplicate request delivery idempotent", async () => {
    const addOne = { action: "add" as const, requestId: randomUUID(), slug: productSlug, qty: 2 };
    const addTwo = { action: "add" as const, requestId: randomUUID(), slug: productSlug, qty: 3 };
    await Promise.all([
      applyShopCartRequest(viewerId, addOne),
      applyShopCartRequest(viewerId, addTwo),
    ]);
    expect((await getMyShopCart(viewerId)).items).toEqual([{ slug: productSlug, qty: 5, unitPriceToman: "450000" }]);

    const repeated = { action: "add" as const, requestId: randomUUID(), slug: productSlug, qty: 4 };
    await Promise.all([
      applyShopCartRequest(viewerId, repeated),
      applyShopCartRequest(viewerId, repeated),
    ]);
    expect((await getMyShopCart(viewerId)).items).toEqual([{ slug: productSlug, qty: 9, unitPriceToman: "450000" }]);
    await expect(applyShopCartRequest(viewerId, { ...repeated, qty: 7 }))
      .rejects.toBeInstanceOf(ShopCartError);
    expect((await getMyShopCart(viewerId)).items).toEqual([{ slug: productSlug, qty: 9, unitPriceToman: "450000" }]);
  });

  it("persists exact quantity edits and refuses products that become unavailable or restricted", async () => {
    await applyShopCartRequest(viewerId, { action: "set", requestId: randomUUID(), slug: productSlug, qty: 6 });
    expect((await getMyShopCart(viewerId)).items).toEqual([{ slug: productSlug, qty: 6, unitPriceToman: "450000" }]);

    await db.product.update({ where: { id: productId }, data: { inStock: false } });
    await expect(applyShopCartRequest(viewerId, { action: "add", requestId: randomUUID(), slug: productSlug, qty: 1 }))
      .rejects.toMatchObject({ code: "cart_item_unavailable" });
    await applyShopCartRequest(viewerId, { action: "set", requestId: randomUUID(), slug: productSlug, qty: 4 });
    expect((await getMyShopCart(viewerId)).items).toEqual([{ slug: productSlug, qty: 4, unitPriceToman: "450000" }]);
    await db.product.update({ where: { id: productId }, data: { inStock: true, isPro: true } });
    await expect(applyShopCartRequest(viewerId, { action: "add", requestId: randomUUID(), slug: productSlug, qty: 1 }))
      .rejects.toMatchObject({ code: "cart_item_unavailable" });

    auth.accessLevel = "pro";
    await applyShopCartRequest(viewerId, { action: "add", requestId: randomUUID(), slug: productSlug, qty: 1 });
    expect((await getMyShopCart(viewerId)).items).toEqual([{ slug: productSlug, qty: 5, unitPriceToman: "450000" }]);
    auth.accessLevel = "public";

    await db.product.update({ where: { id: productId }, data: { isPro: false } });
    await applyShopCartRequest(viewerId, { action: "remove", requestId: randomUUID(), slug: productSlug });
    expect((await getMyShopCart(viewerId)).items).toEqual([]);
  });

  it("runs the authenticated cart API through the real repository and database", async () => {
    const requestId = randomUUID();
    const response = await POST(new Request("http://byte.test/api/me/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add", requestId, slug: productSlug, qty: 2 }),
    }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toMatchObject({ items: [{ slug: productSlug, qty: 2, unitPriceToman: "450000" }] });

    const loaded = await GET();
    expect(loaded.status).toBe(200);
    expect(await loaded.json()).toMatchObject({ items: [{ slug: productSlug, qty: 2, unitPriceToman: "450000" }] });

    const mergeRequest = {
      action: "merge",
      requestId: randomUUID(),
      items: [{ slug: productSlug, qty: 3, unitPriceToman: "1" }, { slug: "unavailable-fixture", qty: 1 }],
    };
    const mergeResponse = await POST(new Request("http://byte.test/api/me/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(mergeRequest),
    }));
    expect(mergeResponse.status).toBe(200);
    expect(await mergeResponse.json()).toMatchObject({
      items: [{ slug: productSlug, qty: 5, unitPriceToman: "450000" }],
      ignoredSlugs: ["unavailable-fixture"],
    });

    const repeatedMerge = await POST(new Request("http://byte.test/api/me/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(mergeRequest),
    }));
    expect(repeatedMerge.status).toBe(200);
    expect(await repeatedMerge.json()).toMatchObject({ items: [{ slug: productSlug, qty: 5, unitPriceToman: "450000" }] });
  });

  it("stores canonical price, requires confirmation after a price change, and ignores guest price snapshots", async () => {
    await applyShopCartRequest(viewerId, { action: "add", requestId: randomUUID(), slug: productSlug, qty: 1 });
    await db.product.update({ where: { id: productId }, data: { priceAmountToman: BigInt(520_000) } });

    await expect(applyShopCartRequest(viewerId, { action: "add", requestId: randomUUID(), slug: productSlug, qty: 1 }))
      .rejects.toMatchObject({ code: "price_review_required" });
    expect((await getMyShopCart(viewerId)).items).toEqual([{ slug: productSlug, qty: 1, unitPriceToman: "450000" }]);

    await expect(applyShopCartRequest(viewerId, {
      action: "accept-price", requestId: randomUUID(), slug: productSlug, expectedPriceToman: "450000",
    })).rejects.toMatchObject({ code: "price_review_required", currentPriceToman: "520000" });
    expect((await getMyShopCart(viewerId)).items).toEqual([{ slug: productSlug, qty: 1, unitPriceToman: "450000" }]);
    await applyShopCartRequest(viewerId, {
      action: "accept-price", requestId: randomUUID(), slug: productSlug, expectedPriceToman: "520000",
    });
    expect((await getMyShopCart(viewerId)).items).toEqual([{ slug: productSlug, qty: 1, unitPriceToman: "520000" }]);
    await applyShopCartRequest(viewerId, { action: "add", requestId: randomUUID(), slug: productSlug, qty: 1 });
    expect((await getMyShopCart(viewerId)).items).toEqual([{ slug: productSlug, qty: 2, unitPriceToman: "520000" }]);

    await db.shopCart.deleteMany({ where: { userId: viewerId } });
    const mergeResponse = await POST(new Request("http://byte.test/api/me/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "merge", requestId: randomUUID(), items: [{ slug: productSlug, qty: 1, unitPriceToman: "520000" }] }),
    }));
    expect(mergeResponse.status).toBe(200);
    expect((await mergeResponse.json()).items).toEqual([{ slug: productSlug, qty: 1, unitPriceToman: null }]);
  });

  it("reads guest-cart price and availability live instead of from the cached catalog snapshot", async () => {
    const request = () => CartStatusPOST(new Request("http://byte.test/api/shop/cart-status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slugs: [productSlug, productSlug, "missing-cart-fixture"] }),
    }));

    const initial = await request();
    expect(initial.status).toBe(200);
    expect(initial.headers.get("cache-control")).toContain("no-store");
    expect(await initial.json()).toEqual({ items: [
      { slug: productSlug, available: true, priceToman: "450000" },
      { slug: "missing-cart-fixture", available: false, priceToman: null },
    ] });

    await db.product.update({ where: { id: productId }, data: { priceAmountToman: BigInt(520_000), inStock: false } });
    expect(await (await request()).json()).toEqual({ items: [
      { slug: productSlug, available: false, priceToman: "520000" },
      { slug: "missing-cart-fixture", available: false, priceToman: null },
    ] });

    await db.product.update({ where: { id: productId }, data: { inStock: true, isPro: true } });
    const restricted = await (await request()).json() as { items: Array<{ slug: string; available: boolean; priceToman: string | null }> };
    expect(restricted.items[0]).toEqual({ slug: productSlug, available: false, priceToman: null });
    auth.accessLevel = "pro";
    const pro = await (await request()).json() as { items: Array<{ slug: string; available: boolean; priceToman: string | null }> };
    expect(pro.items[0]).toEqual({ slug: productSlug, available: true, priceToman: "520000" });
  });

  it("blocks an order draft from using a stale cart price until that exact current price is confirmed", async () => {
    await applyShopCartRequest(viewerId, { action: "add", requestId: randomUUID(), slug: productSlug, qty: 1 });
    await db.product.update({ where: { id: productId }, data: { priceAmountToman: BigInt(610_000) } });

    await expect(createShopOrderDraft(viewerId, [{ productId, quantity: 1 }]))
      .rejects.toMatchObject({ code: "price_review_required" });
    expect(await db.shopOrder.count({ where: { userId: viewerId } })).toBe(0);

    await expect(applyShopCartRequest(viewerId, {
      action: "accept-price", requestId: randomUUID(), slug: productSlug, expectedPriceToman: "450000",
    })).rejects.toMatchObject({ code: "price_review_required", currentPriceToman: "610000" });
    await applyShopCartRequest(viewerId, {
      action: "accept-price", requestId: randomUUID(), slug: productSlug, expectedPriceToman: "610000",
    });

    const draft = await createShopOrderDraft(viewerId, [{ productId, quantity: 1 }]);
    expect(draft.subtotalAmountToman).toBe(BigInt(610_000));
    expect(await db.shopOrder.count({ where: { userId: viewerId } })).toBe(1);
  });
});
