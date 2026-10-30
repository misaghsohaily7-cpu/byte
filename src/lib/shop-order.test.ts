import { describe, expect, it } from "vitest";
import { snapshotShopOrder, type ShopOrderLineCandidate } from "./shop-order";

const line = (overrides: Partial<ShopOrderLineCandidate> = {}): ShopOrderLineCandidate => ({
  productId: "product-1",
  productSlug: "coffee-scale",
  productNameFa: "ترازوی قهوه",
  productNameEn: "Coffee scale",
  unitPriceAmountToman: BigInt(850_000),
  quantity: 2,
  ...overrides,
});

describe("shop-order snapshots", () => {
  it("calculates line totals and subtotal exactly in Toman and preserves display facts", () => {
    const result = snapshotShopOrder([
      line({ productSku: "SCALE-1" }),
      line({ productId: "product-2", productSlug: "filter", unitPriceAmountToman: BigInt(120_000), quantity: 3 }),
    ]);
    expect(result).toEqual({
      ok: true,
      snapshot: {
        items: [
          expect.objectContaining({ lineTotalAmountToman: BigInt(1_700_000), productSku: "SCALE-1" }),
          expect.objectContaining({ lineTotalAmountToman: BigInt(360_000) }),
        ],
        subtotalAmountToman: BigInt(2_060_000),
      },
    });
  });

  it("rejects duplicate product-variant pairs, invalid quantities and unpriced lines", () => {
    expect(snapshotShopOrder([line(), line({ quantity: 1 })])).toEqual({ ok: false, error: "duplicate_item" });
    expect(snapshotShopOrder([line({ quantity: 0 })])).toEqual({ ok: false, error: "invalid_quantity" });
    expect(snapshotShopOrder([line({ quantity: 1.5 })])).toEqual({ ok: false, error: "invalid_quantity" });
    expect(snapshotShopOrder([line({ quantity: 100 })])).toEqual({ ok: false, error: "invalid_quantity" });
    expect(snapshotShopOrder([line({ unitPriceAmountToman: BigInt(0) })])).toEqual({ ok: false, error: "invalid_price" });
  });

  it("allows distinct variants and prevents PostgreSQL bigint overflow", () => {
    const variants = snapshotShopOrder([
      line({ variantId: "small" }),
      line({ variantId: "large" }),
    ]);
    expect(variants.ok).toBe(true);
    expect(snapshotShopOrder([line({ unitPriceAmountToman: BigInt("9223372036854775807"), quantity: 2 })]))
      .toEqual({ ok: false, error: "amount_out_of_range" });
  });

  it("rejects empty and oversized orders", () => {
    expect(snapshotShopOrder([])).toEqual({ ok: false, error: "empty_order" });
    expect(snapshotShopOrder(Array.from({ length: 51 }, (_, i) => line({ productId: `p-${i}` }))))
      .toEqual({ ok: false, error: "too_many_items" });
  });
});
