import type { Product } from "@/data/types";
import { normalizeDigits } from "@/lib/cart-math";
import { normalizeFa } from "@/data/shared";

/** Prices are editorial strings. Only accept a single unambiguous amount. */
export function productPriceRials(product: Pick<Product, "price_toman">): bigint | null {
  const amount = product.price_toman;
  if (!amount || !/^[0-9]{1,15}$/.test(amount) || !amount.replace(/^0+/, "")) return null;
  return BigInt(amount) * BigInt(10);
}

export function parseTomanBound(value: string | null): bigint | null {
  if (!value?.trim()) return null;
  const normalized = normalizeDigits(value).trim();
  if (!/^(?:[0-9]+|[0-9]{1,3}(?:[,٬\s][0-9]{3})+)$/.test(normalized)) return null;
  const digits = normalized.replace(/[,٬\s]/g, "");
  return digits.length <= 18 ? BigInt(digits) : null;
}

export type ProductFilters = {
  query: string;
  vertical: string;
  availability: string;
  minToman: bigint | null;
  maxToman: bigint | null;
  sort: string;
  isFa: boolean;
};

export function filterProducts(products: readonly Product[], filters: ProductFilters, tagNames: ReadonlyMap<string, string> = new Map()): Product[] {
  const query = normalizeFa(filters.query);
  const result = products.filter((product) => {
    if (filters.vertical && product.vertical !== filters.vertical) return false;
    if (filters.availability === "available" && !product.in_stock) return false;
    if (filters.availability === "unavailable" && product.in_stock) return false;
    if (query && ![product.name_fa, product.name_en, product.blurb_fa, product.blurb_en, ...product.tags.flatMap((slug) => [slug, tagNames.get(slug) ?? ""])].some((value) => normalizeFa(value).includes(query))) return false;
    if (filters.minToman !== null || filters.maxToman !== null) {
      const price = productPriceRials(product);
      if (price === null || (filters.minToman !== null && price < filters.minToman * BigInt(10)) || (filters.maxToman !== null && price > filters.maxToman * BigInt(10))) return false;
    }
    return true;
  });
  if (filters.sort === "price-asc" || filters.sort === "price-desc") {
    result.sort((a, b) => {
      const left = productPriceRials(a), right = productPriceRials(b);
      if (left === null) return right === null ? 0 : 1;
      if (right === null) return -1;
      const order = left < right ? -1 : left > right ? 1 : 0;
      return filters.sort === "price-desc" ? -order : order;
    });
  } else if (filters.sort === "name") {
    result.sort((a, b) => (filters.isFa ? a.name_fa : a.name_en).localeCompare(filters.isFa ? b.name_fa : b.name_en, filters.isFa ? "fa" : "en"));
  } else if (filters.sort === "newest") {
    result.sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""));
  }
  return result;
}
