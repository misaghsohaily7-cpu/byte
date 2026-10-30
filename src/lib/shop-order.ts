/** Pure pricing/snapshot rules for product-order drafts. All money is integer Toman. */

const MAX_POSTGRES_BIGINT = BigInt("9223372036854775807");

export type ShopOrderLineCandidate = {
  productId: string;
  variantId?: string | null;
  productSlug: string;
  productNameFa: string;
  productNameEn: string;
  productSku?: string | null;
  variantNameFa?: string | null;
  variantNameEn?: string | null;
  variantSku?: string | null;
  unitPriceAmountToman: bigint;
  quantity: number;
};

export type ShopOrderSnapshot = {
  items: Array<ShopOrderLineCandidate & { lineTotalAmountToman: bigint }>;
  subtotalAmountToman: bigint;
};

export type ShopOrderSnapshotError =
  | "empty_order"
  | "too_many_items"
  | "duplicate_item"
  | "invalid_quantity"
  | "invalid_price"
  | "amount_out_of_range";

export function snapshotShopOrder(
  candidates: ShopOrderLineCandidate[],
): { ok: true; snapshot: ShopOrderSnapshot } | { ok: false; error: ShopOrderSnapshotError } {
  if (candidates.length === 0) return { ok: false, error: "empty_order" };
  if (candidates.length > 50) return { ok: false, error: "too_many_items" };

  let subtotalAmountToman = BigInt(0);
  const seen = new Set<string>();
  const items: ShopOrderSnapshot["items"] = [];

  for (const candidate of candidates) {
    const key = `${candidate.productId}\u0000${candidate.variantId ?? ""}`;
    if (seen.has(key)) return { ok: false, error: "duplicate_item" };
    seen.add(key);

    if (!Number.isInteger(candidate.quantity) || candidate.quantity < 1 || candidate.quantity > 99) {
      return { ok: false, error: "invalid_quantity" };
    }
    if (candidate.unitPriceAmountToman <= BigInt(0)) {
      return { ok: false, error: "invalid_price" };
    }

    const lineTotalAmountToman = candidate.unitPriceAmountToman * BigInt(candidate.quantity);
    if (lineTotalAmountToman > MAX_POSTGRES_BIGINT || subtotalAmountToman + lineTotalAmountToman > MAX_POSTGRES_BIGINT) {
      return { ok: false, error: "amount_out_of_range" };
    }
    subtotalAmountToman += lineTotalAmountToman;
    items.push({ ...candidate, lineTotalAmountToman });
  }

  return { ok: true, snapshot: { items, subtotalAmountToman } };
}
