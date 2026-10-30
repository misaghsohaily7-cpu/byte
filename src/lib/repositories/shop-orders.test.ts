import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  findMany: vi.fn(), create: vi.fn(), transaction: vi.fn(), resolveViewer: vi.fn(),
  reservationFindMany: vi.fn(), reservationCreate: vi.fn(), executeRaw: vi.fn(),
  productUpdateMany: vi.fn(), productFindUnique: vi.fn(), variantUpdateMany: vi.fn(), variantFindUnique: vi.fn(),
  cartFindUnique: vi.fn(), queryRaw: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  db: {
    product: { findMany: h.findMany, updateMany: h.productUpdateMany, findUnique: h.productFindUnique },
    productVariant: { updateMany: h.variantUpdateMany, findUnique: h.variantFindUnique },
    shopOrder: { create: h.create },
    shopInventoryReservation: { findMany: h.reservationFindMany, create: h.reservationCreate },
    shopCart: { findUnique: h.cartFindUnique },
    $transaction: h.transaction,
  },
}));
vi.mock("@/lib/membership", () => ({ resolveViewer: h.resolveViewer }));

import { createShopOrderDraft, ShopOrderDraftError } from "./shop-orders";

const product = {
  id: "product-1", slug: "scale", nameFa: "ترازوی قهوه", nameEn: "Coffee scale",
  sku: "SCALE-1", priceAmountToman: BigInt(450_000), variants: [],
};

describe("createShopOrderDraft", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.resolveViewer.mockResolvedValue({ userId: "user-1", accessLevel: "public" });
    h.findMany.mockResolvedValue([product]);
    h.reservationFindMany.mockResolvedValue([]);
    h.create.mockImplementation(async ({ data }) => ({
      id: "order-1", orderRef: data.orderRef, userId: data.userId, ...data,
      items: data.items.create.map((item: object, index: number) => ({ id: `order-item-${index + 1}`, ...item })), createdAt: new Date(),
    }));
    h.reservationCreate.mockResolvedValue({ id: "reservation-1" });
    h.cartFindUnique.mockResolvedValue(null);
    h.transaction.mockImplementation(async (callback) => callback({
      product: { findMany: h.findMany },
      productVariant: { updateMany: h.variantUpdateMany, findUnique: h.variantFindUnique },
      shopOrder: { create: h.create },
      shopInventoryReservation: { findMany: h.reservationFindMany, create: h.reservationCreate },
      shopCart: { findUnique: h.cartFindUnique },
      $queryRaw: h.queryRaw,
      $executeRaw: h.executeRaw,
    }));
  });

  it("reads canonical catalog price and writes immutable Toman snapshots, never a payable total", async () => {
    const result = await createShopOrderDraft("user-1", [
      { productId: "product-1", quantity: 2, priceAmountToman: BigInt(1) } as never,
    ]);
    expect(h.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        published: true, isPro: false, inStock: true, statusFa: "published", statusEn: "published", approvalStatus: "approved",
      }),
    }));
    expect(h.reservationCreate).not.toHaveBeenCalled();
    const createData = h.create.mock.calls[0][0].data;
    expect(createData).toMatchObject({
      userId: "user-1", status: "DRAFT", paymentStatus: "NOT_STARTED", currency: "TOMAN",
      subtotalAmountToman: BigInt(900_000), shippingAmountToman: null, totalAmountToman: null,
      items: { create: [expect.objectContaining({
        productId: "product-1", productSlug: "scale", productNameFa: "ترازوی قهوه",
        unitPriceAmountToman: BigInt(450_000), quantity: 2, lineTotalAmountToman: BigInt(900_000), currency: "TOMAN",
      })] },
    });
    expect(result.subtotalAmountToman).toBe(BigInt(900_000));
  });

  it("refuses unavailable products, unreviewed prices, and variants without their own price", async () => {
    h.findMany.mockResolvedValueOnce([]);
    await expect(createShopOrderDraft("user-1", [{ productId: "missing", quantity: 1 }]))
      .rejects.toMatchObject({ code: "item_unavailable" });

    h.findMany.mockResolvedValueOnce([{ ...product, priceAmountToman: null }]);
    await expect(createShopOrderDraft("user-1", [{ productId: "product-1", quantity: 1 }]))
      .rejects.toMatchObject({ code: "price_review_required" });

    h.findMany.mockResolvedValueOnce([{ ...product, variants: [{
      id: "variant-1", productId: "product-1", nameFa: "کوچک", nameEn: "Small", sku: "SCALE-S", priceAmountToman: null,
    }] }]);
    await expect(createShopOrderDraft("user-1", [{ productId: "product-1", variantId: "variant-1", quantity: 1 }]))
      .rejects.toMatchObject({ code: "price_review_required" });
    expect(h.create).not.toHaveBeenCalled();
  });

  it("rejects a draft at a changed cart price until the server snapshot is explicitly accepted", async () => {
    h.cartFindUnique.mockResolvedValueOnce({ items: [{
      productId: "product-1", quantity: 2, unitPriceSnapshotToman: BigInt(400_000),
    }] });
    await expect(createShopOrderDraft("user-1", [{ productId: "product-1", quantity: 1 }]))
      .rejects.toMatchObject({ code: "price_review_required" });
    expect(h.create).not.toHaveBeenCalled();

    h.cartFindUnique.mockResolvedValueOnce({ items: [{
      productId: "product-1", quantity: 2, unitPriceSnapshotToman: BigInt(450_000),
    }] });
    await createShopOrderDraft("user-1", [{ productId: "product-1", quantity: 1 }]);
    expect(h.create).toHaveBeenCalledOnce();
  });

  it("rejects a variant that does not resolve under the selected product", async () => {
    h.findMany.mockResolvedValueOnce([{ ...product, variants: [] }]);
    await expect(createShopOrderDraft("user-1", [{ productId: "product-1", variantId: "foreign-variant", quantity: 1 }]))
      .rejects.toBeInstanceOf(ShopOrderDraftError);
    expect(h.create).not.toHaveBeenCalled();
  });

  it("only includes restricted products for the matching paid account", async () => {
    h.resolveViewer.mockResolvedValueOnce({ userId: "user-1", accessLevel: "pro" });
    await createShopOrderDraft("user-1", [{ productId: "product-1", quantity: 1 }]);
    expect(h.findMany.mock.calls[0][0].where).not.toHaveProperty("isPro");

    h.resolveViewer.mockResolvedValueOnce({ userId: "another-user", accessLevel: "pro" });
    await createShopOrderDraft("user-1", [{ productId: "product-1", quantity: 1 }]);
    expect(h.findMany.mock.calls[1][0].where).toHaveProperty("isPro", false);
  });

  it("reserves tracked stock atomically and rejects a stale stock snapshot", async () => {
    h.findMany.mockResolvedValueOnce([{ ...product, stockQuantity: 3, reservedQuantity: 0 }]);
    h.executeRaw.mockResolvedValueOnce(1);
    await createShopOrderDraft("user-1", [{ productId: "product-1", quantity: 2 }]);
    expect(h.executeRaw).toHaveBeenCalledOnce();
    expect(h.reservationCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        orderId: "order-1",
        items: { create: [{ orderItemId: "order-item-1", productId: "product-1", variantId: null, target: "PRODUCT", quantity: 2 }] },
      }),
    }));

    h.findMany.mockResolvedValueOnce([{ ...product, stockQuantity: 1, reservedQuantity: 0 }]);
    h.executeRaw.mockResolvedValueOnce(0);
    await expect(createShopOrderDraft("user-1", [{ productId: "product-1", quantity: 2 }]))
      .rejects.toMatchObject({ code: "stock_unavailable" });
  });
});
