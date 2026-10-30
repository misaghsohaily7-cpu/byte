import { describe, expect, it } from "vitest";
import type { Product } from "@/data/types";
import { filterProducts, parseTomanBound, productPriceRials, type ProductFilters } from "./product-catalog-filters";

const product = (slug: string, price_fa: string | undefined, extra: Partial<Product> = {}): Product => ({
  slug, name_fa: slug, name_en: slug, blurb_fa: "", blurb_en: "", price_fa,
  published: true, in_stock: true, tags: [], related_recipe_ids: [], related_article_ids: [], related_product_ids: [], ...extra,
});
const base: ProductFilters = { query: "", vertical: "", availability: "", minToman: null, maxToman: null, sort: "default", isFa: true };

describe("product price and filters", () => {
  it("converts clear Persian toman and English rial prices without guessing ranges or currencies", () => {
    expect(productPriceRials(product("a", "۸۵۰٬۰۰۰ تومان", { price_toman: "850000" }))).toBe(BigInt(8500000));
    expect(productPriceRials(product("b", "850,000 IRR", { price_toman: "85000" }))).toBe(BigInt(850000));
    expect(productPriceRials(product("c", "۱۰۰ تا ۲۰۰ تومان"))).toBeNull();
    expect(productPriceRials(product("d", "$12.50"))).toBeNull();
    expect(productPriceRials(product("e", "تماس بگیرید"))).toBeNull();
    expect(productPriceRials(product("legacy", "۸۵۰٬۰۰۰ تومان", { price_en: "850,000 IRR" }))).toBeNull();
    expect(parseTomanBound("۱٬۲۵۰٬۰۰۰")).toBe(BigInt(1250000));
    expect(parseTomanBound("850 000")).toBe(BigInt(850000));
    expect(parseTomanBound("850 80")).toBeNull();
    expect(parseTomanBound("1.5")).toBeNull();
  });

  it("combines price, stock and world filters and excludes unknown prices", () => {
    const items = [product("one", "۱۰۰ تومان", { price_toman: "100", vertical: "cooking" }), product("two", "۲۰۰ تومان", { price_toman: "200", vertical: "cooking", in_stock: false }), product("unknown", "تماس بگیرید", { vertical: "cooking" }), product("other", "۱۰۰ تومان", { price_toman: "100", vertical: "bakery" })];
    const result = filterProducts(items, { ...base, vertical: "cooking", availability: "available", minToman: BigInt(50), maxToman: BigInt(150) });
    expect(result.map((item) => item.slug)).toEqual(["one"]);
  });

  it("sorts numeric prices correctly, keeps unknown prices last and searches Persian tags", () => {
    const items = [product("unknown", "تماس بگیرید"), product("expensive", "۱٬۰۰۰ تومان", { price_toman: "1000" }), product("cheap", "۲۰۰ تومان", { price_toman: "200", tags: ["coffee"] })];
    expect(filterProducts(items, { ...base, sort: "price-desc" }).map((item) => item.slug)).toEqual(["expensive", "cheap", "unknown"]);
    expect(filterProducts(items, { ...base, query: "قهوه" }, new Map([["coffee", "قهوه coffee"]])).map((item) => item.slug)).toEqual(["cheap"]);
  });
});
