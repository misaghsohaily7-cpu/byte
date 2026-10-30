import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ transaction: vi.fn(), resolveViewer: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { $transaction: h.transaction } }));
vi.mock("@/lib/membership", () => ({ resolveViewer: h.resolveViewer }));

import { applyShopCartRequest, ShopCartError } from "./shop-cart";

type Item = { id: string; cartId: string; productId: string; quantity: number; unitPriceSnapshotToman: bigint | null; createdAt: Date };
let items: Map<string, Item>;
let receipts: Map<string, { payloadHash: string; ignoredSlugs: string[] }>;
let revision: number;
let tx: Record<string, any>;

const products = [
  { id: "p-scale", slug: "scale", published: true, isPro: false, inStock: true, stockQuantity: null, reservedQuantity: 0, priceAmountToman: BigInt(450_000), statusFa: "published", statusEn: "published", approvalStatus: "approved" },
  { id: "p-kettle", slug: "kettle", published: true, isPro: false, inStock: true, stockQuantity: null, reservedQuantity: 0, priceAmountToman: BigInt(250_000), statusFa: "published", statusEn: "published", approvalStatus: "approved" },
];

describe("account shop cart repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    items = new Map();
    receipts = new Map();
    revision = 0;
    products[0].inStock = true;
    products[0].priceAmountToman = BigInt(450_000);
    h.resolveViewer.mockResolvedValue({ userId: "user-1", accessLevel: "public" });
    const available = (product: typeof products[number], where: Record<string, unknown>) =>
      product.slug === where.slug && product.published && product.inStock && product.statusFa === "published" && product.statusEn === "published" && product.approvalStatus === "approved" && (!where.isPro || !product.isPro);
    tx = {
      $queryRaw: vi.fn(async () => []),
      shopCart: {
        upsert: vi.fn(async () => ({ id: "cart-1" })),
        update: vi.fn(async () => ({ revision: ++revision })),
        findUnique: vi.fn(async () => ({
          revision,
          items: [...items.values()].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).map((item) => ({
            quantity: item.quantity,
            unitPriceSnapshotToman: item.unitPriceSnapshotToman,
            product: { slug: products.find((p) => p.id === item.productId)?.slug ?? "deleted" },
          })),
        })),
      },
      shopCartRequest: {
        deleteMany: vi.fn(async () => ({ count: 0 })),
        findUnique: vi.fn(async ({ where }: any) => receipts.get(where.cartId_requestId.requestId) ?? null),
        create: vi.fn(async ({ data }: any) => {
          receipts.set(data.requestId, { payloadHash: data.payloadHash, ignoredSlugs: data.ignoredSlugs });
          return data;
        }),
      },
      shopCartItem: {
        findUnique: vi.fn(async ({ where }: any) => {
          const item = items.get(where.cartId_productId.productId);
          return item ? { id: item.id, quantity: item.quantity, unitPriceSnapshotToman: item.unitPriceSnapshotToman } : null;
        }),
        create: vi.fn(async ({ data }: any) => {
          const item = { ...data, id: `item-${items.size + 1}`, createdAt: new Date(items.size) };
          items.set(data.productId, item);
          return item;
        }),
        update: vi.fn(async ({ where, data }: any) => {
          const item = [...items.values()].find((value) => value.id === where.id)!;
          const updated = { ...item, ...data };
          items.set(item.productId, updated);
          return updated;
        }),
        upsert: vi.fn(async ({ where, create, update }: any) => {
          const productId = where.cartId_productId.productId;
          const current = items.get(productId);
          if (current) {
            const next = { ...current, ...update };
            items.set(productId, next);
            return next;
          }
          const next = { ...create, id: `item-${items.size + 1}`, createdAt: new Date(items.size) };
          items.set(productId, next);
          return next;
        }),
        deleteMany: vi.fn(async ({ where }: any) => {
          if (where.productId) items.delete(where.productId);
          else items.clear();
          return { count: 1 };
        }),
      },
      product: {
        findFirst: vi.fn(async ({ where }: any) => products.find((p) => available(p, where)) ?? null),
        findUnique: vi.fn(async ({ where }: any) => products.find((p) => p.slug === where.slug) ?? null),
        findMany: vi.fn(async ({ where }: any) => products.filter((p) => where.slug.in.includes(p.slug) && available(p, { ...where, slug: p.slug }))),
      },
    };
    h.transaction.mockImplementation(async (callback: (client: unknown) => Promise<unknown>) => callback(tx));
  });

  it("applies add once despite duplicate delivery and rejects request-id reuse with different intent", async () => {
    const request = { action: "add" as const, requestId: "3c9fb5dc-f1a8-4c9e-8fe7-bd11d91b69a2", slug: "scale", qty: 2 };
    const first = await applyShopCartRequest("user-1", request);
    const duplicate = await applyShopCartRequest("user-1", request);
    expect(first.items).toEqual([{ slug: "scale", qty: 2, unitPriceToman: "450000" }]);
    expect(duplicate.items).toEqual(first.items);
    expect(tx.shopCartItem.create).toHaveBeenCalledTimes(1);
    await expect(applyShopCartRequest("user-1", { ...request, qty: 3 })).rejects.toMatchObject({ code: "request_id_reused" });
    expect(items.get("p-scale")?.quantity).toBe(2);
  });

  it("requires explicit current-price confirmation before increasing a stale account line", async () => {
    await applyShopCartRequest("user-1", { action: "add", requestId: "c8d0c6d0-1251-4329-8f8f-3fb1cda5d8d2", slug: "scale", qty: 1 });
    products[0].priceAmountToman = BigInt(500_000);

    await expect(applyShopCartRequest("user-1", { action: "add", requestId: "5426f86e-26ec-4bde-a716-dc2444b8b4c1", slug: "scale", qty: 1 }))
      .rejects.toMatchObject({ code: "price_review_required" });
    await expect(applyShopCartRequest("user-1", { action: "set", requestId: "4c3aa02c-75f2-4288-97c6-8ce1138dcf9d", slug: "scale", qty: 2 }))
      .rejects.toMatchObject({ code: "price_review_required" });
    await expect(applyShopCartRequest("user-1", {
      action: "accept-price", requestId: "ef9a5ca9-ff30-47ae-a49b-f3e6a639b338", slug: "scale", expectedPriceToman: "450000",
    })).rejects.toMatchObject({ code: "price_review_required", currentPriceToman: "500000" });

    const accepted = await applyShopCartRequest("user-1", { action: "accept-price", requestId: "4e3e6939-a0da-470c-8846-a2f5c54650a5", slug: "scale", expectedPriceToman: "500000" });
    expect(accepted.items).toEqual([{ slug: "scale", qty: 1, unitPriceToman: "500000" }]);
    const increased = await applyShopCartRequest("user-1", { action: "set", requestId: "4df4cfd5-3867-42ab-bbd2-04484f76f905", slug: "scale", qty: 2 });
    expect(increased.items).toEqual([{ slug: "scale", qty: 2, unitPriceToman: "500000" }]);
  });

  it("allows reducing/removing a line after its product becomes unavailable", async () => {
    await applyShopCartRequest("user-1", { action: "add", requestId: "e5e67af8-727b-4538-aacc-5e663d6e391c", slug: "scale", qty: 3 });
    products[0].inStock = false;
    const reduced = await applyShopCartRequest("user-1", { action: "set", requestId: "180d1dd9-f73a-48f9-90c9-20838b2ad363", slug: "scale", qty: 2 });
    expect(reduced.items).toEqual([{ slug: "scale", qty: 2, unitPriceToman: "450000" }]);
    const removed = await applyShopCartRequest("user-1", { action: "set", requestId: "a8cb6161-5e89-4af2-b0cf-a726ecc1f7cb", slug: "scale", qty: 0 });
    expect(removed.items).toEqual([]);
  });

  it("does not trust guest price snapshots while merging a new account line", async () => {
    const merged = await applyShopCartRequest("user-1", {
      action: "merge", requestId: "fe1bb5e4-60d9-4b1d-9122-3f3b58546822",
      items: [{ slug: "scale", qty: 1, unitPriceToman: "1" }],
    });
    expect(merged.items).toEqual([{ slug: "scale", qty: 1, unitPriceToman: null }]);
  });

  it("merges guest lines once, caps quantity, and reports unavailable slugs", async () => {
    const request = {
      action: "merge" as const,
      requestId: "70f26da0-5e4a-401e-86b3-47be39ccb3d4",
      items: [{ slug: "scale", qty: 99 }, { slug: "ghost", qty: 2 }],
    };
    const first = await applyShopCartRequest("user-1", request);
    const duplicate = await applyShopCartRequest("user-1", request);
    expect(first.items).toEqual([{ slug: "scale", qty: 99, unitPriceToman: null }]);
    expect(first.ignoredSlugs).toEqual(["ghost"]);
    expect(duplicate.items).toEqual(first.items);
    expect(duplicate.ignoredSlugs).toEqual(["ghost"]);
    expect(tx.shopCartItem.create).toHaveBeenCalledTimes(1);
  });

  it("rejects unavailable adds, supports zero quantity as remove, and clears all items", async () => {
    await expect(applyShopCartRequest("user-1", {
      action: "add", requestId: "5fc742d9-c53a-49ae-aea0-d830aeb27dfa", slug: "ghost", qty: 1,
    })).rejects.toBeInstanceOf(ShopCartError);
    await applyShopCartRequest("user-1", {
      action: "add", requestId: "6004c90c-babd-4cd7-b1d4-3e64094e64d9", slug: "scale", qty: 1,
    });
    await applyShopCartRequest("user-1", {
      action: "set", requestId: "0eab59d0-3736-470f-b29a-52997c90beec", slug: "scale", qty: 0,
    });
    expect(items.size).toBe(0);
    await applyShopCartRequest("user-1", {
      action: "merge", requestId: "5915e071-1590-4a3b-b057-f5fb0e098152", items: [{ slug: "scale", qty: 2 }],
    });
    await applyShopCartRequest("user-1", { action: "clear", requestId: "261eab4b-3287-40da-92b8-6b16a9aafc32" });
    expect(items.size).toBe(0);
  });
});
