import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { updateAdminProduct } from "./products";
import { applyShopCartRequest } from "./shop-cart";
import { POST } from "@/app/api/me/shop-orders/route";
import { POST as expireInventory } from "@/app/api/internal/shop-inventory/expire/route";
import { getPublicProductBySlug } from "@/data/index";

const auth = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/me-guard", () => ({
  requireLiveMe: vi.fn(async () => ({ ok: true, userId: auth.userId, sver: 0 })),
}));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: vi.fn(() => true), rateLimitAsync: vi.fn(async () => true) }));
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }));
vi.mock("@/lib/membership", () => ({
  resolveViewer: vi.fn(async () => ({ userId: auth.userId, accessLevel: "public" })),
}));

const userId = randomUUID();
const suffix = randomUUID();
const productSlug = `bw051-stock-${suffix}`;
const variantProductSlug = `bw051-variant-stock-${suffix}`;
let productId = "";
let variantProductId = "";
let variantId = "";
const previousInventorySecret = process.env.BYTE_INVENTORY_SECRET;

async function expireReservation(orderId: string) {
  await db.shopInventoryReservation.update({
    where: { orderId },
    data: { expiresAt: new Date(Date.now() - 1_000) },
  });
  return runExpiry();
}

async function runExpiry() {
  return expireInventory(new Request("http://byte.test/api/internal/shop-inventory/expire", {
    method: "POST",
    headers: { authorization: "Bearer test-bw051-inventory-secret" },
  }));
}

async function createDraft(items: Array<{ productId: string; variantId?: string; quantity: number }>) {
  return POST(new Request("http://byte.test/api/me/shop-orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items }),
  }));
}

beforeAll(async () => {
  auth.userId = userId;
  process.env.BYTE_INVENTORY_SECRET = "test-bw051-inventory-secret";
  await db.user.create({ data: { id: userId, email: `bw051-${suffix}@byte.test` } });
  const product = await db.product.create({ data: {
    slug: productSlug,
    nameFa: "محصول موجودی محدود آزمایشی",
    nameEn: "Limited inventory integration fixture",
    blurbFa: "متن آزمایشی",
    blurbEn: "Test fixture",
    priceAmountToman: BigInt(25_000),
    stockQuantity: 5,
    relatedRecipeIds: [],
    relatedArticleIds: [],
    relatedProductIds: [],
  } });
  productId = product.id;
  const variantProduct = await db.product.create({ data: {
    slug: variantProductSlug,
    nameFa: "محصول با گونه آزمایشی",
    nameEn: "Variant inventory integration fixture",
    blurbFa: "متن آزمایشی",
    blurbEn: "Test fixture",
    priceAmountToman: BigInt(50_000),
    stockQuantity: 20,
    relatedRecipeIds: [],
    relatedArticleIds: [],
    relatedProductIds: [],
  } });
  variantProductId = variantProduct.id;
  const variant = await db.productVariant.create({ data: {
    productId: variantProduct.id,
    nameFa: "یک عددی",
    nameEn: "Single unit",
    priceAmountToman: BigInt(52_000),
    stockQuantity: 1,
  } });
  variantId = variant.id;
});

afterAll(async () => {
  await db.shopOrder.deleteMany({ where: { userId } });
  if (productId) await db.product.deleteMany({ where: { id: productId } });
  if (variantProductId) await db.product.deleteMany({ where: { id: variantProductId } });
  await db.user.deleteMany({ where: { id: userId } });
  if (previousInventorySecret === undefined) delete process.env.BYTE_INVENTORY_SECRET;
  else process.env.BYTE_INVENTORY_SECRET = previousInventorySecret;
});

describe("shop inventory holds on isolated PostgreSQL", () => {
  it("prevents concurrent overselling, protects reserved quantities from admin reduction, and releases once on expiry", async () => {
    const results = await Promise.all([
      createDraft([{ productId, quantity: 3 }]),
      createDraft([{ productId, quantity: 3 }]),
    ]);
    const responses = await Promise.all(results.map(async (response) => ({ status: response.status, body: await response.json() as { order?: { id: string } } })));
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(responses.find((response) => response.status === 409)?.body).toEqual({ error: "stock_unavailable" });

    const reservedProduct = await db.product.findUniqueOrThrow({ where: { id: productId } });
    expect(reservedProduct.stockQuantity).toBe(5);
    expect(reservedProduct.reservedQuantity).toBe(3);
    expect(await db.shopInventoryReservation.count({ where: { status: "ACTIVE" } })).toBe(1);
    const successfulOrderId = responses.find((response) => response.status === 201)!.body.order!.id;

    await expect(updateAdminProduct(productId, { stockQuantity: 2 })).rejects.toThrow("stock_below_reserved");
    await updateAdminProduct(productId, { stockQuantity: 3 });
    await expect(updateAdminProduct(productId, { stockQuantity: null })).rejects.toThrow("stock_below_reserved");

    await db.shopInventoryReservation.update({
      where: { orderId: successfulOrderId },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    const concurrentExpiry = await Promise.all([runExpiry(), runExpiry()]);
    expect(concurrentExpiry.map((response) => response.status)).toEqual([200, 200]);
    const expiryResults = await Promise.all(concurrentExpiry.map((response) => response.json()));
    expect(expiryResults.reduce((total, result) => total + result.released, 0)).toBe(1);
    expect(expiryResults.reduce((total, result) => total + result.releasedUnits, 0)).toBe(3);
    const releasedProduct = await db.product.findUniqueOrThrow({ where: { id: productId } });
    expect(releasedProduct.reservedQuantity).toBe(0);
    expect(await db.shopInventoryReservation.count({ where: { status: "EXPIRED" } })).toBe(1);

    const repeatedPass = await runExpiry();
    expect(repeatedPass.status).toBe(200);
    expect(await repeatedPass.json()).toMatchObject({ selected: 0, released: 0, releasedUnits: 0 });
    await updateAdminProduct(productId, { stockQuantity: 2 });
    expect((await db.product.findUniqueOrThrow({ where: { id: productId } })).stockQuantity).toBe(2);
  });

  it("tracks variant stock independently from pooled product stock", async () => {
    const first = await createDraft([{ productId: variantProductId, variantId, quantity: 1 }]);
    expect(first.status).toBe(201);
    const firstBody = await first.json() as { order: { id: string } };
    const variant = await db.productVariant.findUniqueOrThrow({ where: { id: variantId } });
    const parent = await db.product.findUniqueOrThrow({ where: { id: variantProductId } });
    expect(variant.reservedQuantity).toBe(1);
    expect(parent.reservedQuantity).toBe(0);

    const second = await createDraft([{ productId: variantProductId, variantId, quantity: 1 }]);
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ error: "stock_unavailable" });

    const expired = await expireReservation(firstBody.order.id);
    expect(expired.status).toBe(200);
    const expiryResult = await expired.json() as { releasedUnits: number };
    // Another bounded expiry pass may claim this global due row first while
    // integration files run concurrently. The invariant is exactly-once
    // release and zero remaining reservation, not which worker reports it.
    expect([0, 1]).toContain(expiryResult.releasedUnits);
    expect((await db.productVariant.findUniqueOrThrow({ where: { id: variantId } })).reservedQuantity).toBe(0);
    expect(await db.shopInventoryReservation.count({ where: { orderId: firstBody.order.id, status: "EXPIRED" } })).toBe(1);
  });

  it("derives public stock state from remaining quantity and keeps the hold expiry private", async () => {
    const response = await createDraft([{ productId, quantity: 1 }]);
    expect(response.status).toBe(201);
    const body = await response.json() as { order: { reservationExpiresAt: string | null; totalAmountToman: string | null } };
    expect(body.order.reservationExpiresAt).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(body.order.totalAmountToman).toBeNull();
    expect((await getPublicProductBySlug(productSlug))?.in_stock).toBe(true);

    const lastUnit = await createDraft([{ productId, quantity: 1 }]);
    expect(lastUnit.status).toBe(201);
    const unavailable = await getPublicProductBySlug(productSlug);
    expect(unavailable?.in_stock).toBe(false);
    expect(unavailable).not.toHaveProperty("stockQuantity");
    await expect(applyShopCartRequest(userId, {
      action: "add", requestId: randomUUID(), slug: productSlug, qty: 1,
    })).rejects.toMatchObject({ code: "cart_item_unavailable" });
  });
});
