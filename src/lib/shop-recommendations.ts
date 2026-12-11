import type { Product } from "@/data/types";

export function isPurchasableProduct(product: Product): boolean {
  return Boolean(
    product.published &&
      product.in_stock &&
      product.price_toman &&
      /^[1-9][0-9]{0,14}$/.test(product.price_toman),
  );
}

/**
 * Picks up to `limit` in-stock priced companion products for the cart cross-sell shelf.
 * Ranks explicit related_product_ids highest, then matching vertical and shared tags.
 */
export function pickCartCrossSellProducts({
  cartSlugs,
  allProducts,
  limit = 4,
}: {
  cartSlugs: readonly string[];
  allProducts: readonly Product[];
  limit?: number;
}): Product[] {
  if (limit <= 0 || cartSlugs.length === 0) return [];
  const inCart = new Set(cartSlugs);
  const cartProducts = allProducts.filter((p) => inCart.has(p.slug));
  if (cartProducts.length === 0) return [];

  const directLinks = new Set(cartProducts.flatMap((p) => p.related_product_ids ?? []));
  const cartVerticals = new Set(
    cartProducts.map((p) => p.vertical).filter((v): v is string => Boolean(v)),
  );
  const cartTags = new Set(cartProducts.flatMap((p) => p.tags ?? []));

  const scored: Array<{ product: Product; score: number; index: number }> = [];
  allProducts.forEach((product, index) => {
    if (inCart.has(product.slug) || !isPurchasableProduct(product)) return;
    let score = 0;
    if (directLinks.has(product.slug)) score += 10;
    if (product.vertical && cartVerticals.has(product.vertical)) score += 4;
    for (const tag of product.tags ?? []) {
      if (cartTags.has(tag)) score += 2;
    }
    scored.push({ product, score, index });
  });

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.slice(0, limit).map((item) => item.product);
}

export function computeFreeShippingProgress({
  subtotalToman,
  thresholdToman,
}: {
  subtotalToman: bigint;
  thresholdToman: bigint;
}): { remainingToman: bigint; percent: number; unlocked: boolean } {
  if (thresholdToman <= BigInt(0)) {
    return { remainingToman: BigInt(0), percent: 100, unlocked: true };
  }
  if (subtotalToman >= thresholdToman) {
    return { remainingToman: BigInt(0), percent: 100, unlocked: true };
  }
  const remainingToman = thresholdToman - subtotalToman;
  const rawPct = Number((subtotalToman * BigInt(100)) / thresholdToman);
  return {
    remainingToman,
    percent: Math.min(99, Math.max(0, rawPct)),
    unlocked: false,
  };
}
