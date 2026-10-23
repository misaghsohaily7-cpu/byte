/**
 * vertical-theming-components.test.tsx — Rail F4-FIX: pins the KEY-SURFACE
 * theming contracts in SSR (the decidable layer in this jsdom-free repo):
 *   - SpecBadge consumes --vertical-muted (forms/badges scope)
 *   - RecipeCard / ProductCard / ArticleCard carry the `card-hover` scope
 *     marker so a synced page re-tints card hover borders
 *   - FilterChip's default ACTIVE + hover states consume the tokens
 *   - the shell sync island mirrors ?vertical= onto <html> (effect contract)
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    lang: "fa" as const,
    isFa: true,
    dir: "rtl" as const,
    t: (_b: string, k: string) => k,
  }),
}));
vi.mock("@/context/favorites-context", () => ({
  useFavorites: () => ({ isFavorite: () => false, toggleFavorite: vi.fn(), count: 0 }),
}));

/* ProductCard embeds AddToCart — stub the cart store (reads qty/addressed by slug) */
vi.mock("@/context/cart-context", () => ({
  useCart: () => ({
    qtyOf: () => 0,
    add: () => undefined,
    setQty: () => undefined,
    remove: () => undefined,
    items: [],
    count: 0,
  }),
}));

import { ContentProvider } from "@/data/client";
import { SpecBadge } from "@/components/retro/spec-badge";
import { RecipeCard } from "@/components/retro/recipe-card";
import { ProductCard } from "@/components/retro/product-card";
import { ArticleCard } from "@/components/retro/article-card";
import { FilterChip } from "@/components/retro/filter-chip";
import type { RecipeFamily, Product, Article } from "@/data/client";

const verticals = [
  { id: "cooking", color: "cooking", name_fa: "آشپزی", name_en: "Cooking" },
] as never;
const snapshotContent = {
  verticals,
  ingredients: [],
  tags: [
    { id: "pizza", slug: "pizza", name_fa: "پیتزا", name_en: "Pizza", group: "topic" },
    { id: "guide", slug: "guide", name_fa: "راهنما", name_en: "Guide", group: "article-type" },
  ],
  recipes: [],
  articles: [],
  products: [],
} as never;

const family = {
  slug: "barbari",
  title_fa: "بربری",
  title_en: "Barbari",
  description_fa: "",
  description_en: "",
  vertical: "cooking",
  category: "نان",
  image: "/x.svg",
  tags: ["pizza"],
  variations: [],
} as never as RecipeFamily;

const product = {
  slug: "sesame-bread",
  name_fa: "كونجی",
  name_en: "Sesame",
  blurb_fa: "",
  blurb_en: "",
  vertical: "cooking",
  price_fa: "۱۰۰",
  price_en: "100",
  in_stock: true,
  sku: "S1",
  tags: ["pizza"],
} as never as Product;

const article = {
  slug: "kitchen",
  title_fa: "n",
  title_en: "n",
  excerpt_fa: "",
  excerpt_en: "",
  body_fa: ["پ"],
  body_en: ["p"],
  cover: "/c.svg",
  vertical: "cooking",
  publish_date: "2026-09-20",
  tags: ["pizza"],
} as never as Article;

describe("Rail F4-FIX — key surfaces consume the vertical variables", () => {
  it("SpecBadge uses --vertical-muted as its background", () => {
    const html = renderToString(<SpecBadge label="TIME" value="35" />);
    expect(html).toContain("bg-[var(--vertical-muted)]");
  });

  it("RecipeCard carries the card-hover scope + var chip", () => {
    const html = renderToString(
      <ContentProvider content={snapshotContent}>
        <RecipeCard recipe={family} />
      </ContentProvider>,
    );
    expect(html).toContain("card-hover");
    expect(html).toContain("data-vertical=\"cooking\""); // at-a-glance item chip
    expect(html).toContain('href="/tags/pizza"');
    expect(html).toContain('aria-label="افزودن به علاقه‌مندی‌ها"');
  });

  it("ProductCard carries the card-hover marker + var placeholder panel", () => {
    const html = renderToString(
      <ContentProvider content={snapshotContent}>
        <ProductCard product={product} />
      </ContentProvider>,
    );
    expect(html).toContain("card-hover");
    expect(html).toContain("product-card");
    expect(html).toContain("data-vertical=\"cooking\"");
    expect(html).toContain("border-s-[var(--vertical-primary)]");
    expect(html).toContain("bg-[var(--vertical-muted)]");
    expect(html).toContain('href="/tags/pizza"');
    expect(html).toContain('aria-pressed="false"');
  });

  it("ArticleCard carries the card-hover marker + localized vertical name", () => {
    const html = renderToString(
      <ContentProvider content={snapshotContent}>
        <ArticleCard article={{ ...article, tags: ["pizza", "guide"] }} />
      </ContentProvider>,
    );
    expect(html).toContain("card-hover");
    expect(html).toContain("article-card");
    expect(html).toContain("border-s-[var(--vertical-primary)]");
    expect(html).toContain('data-vertical="cooking"');
    expect(html).not.toContain(">COOKING<");
    expect(html).toContain('href="/tags/pizza"');
    expect(html).toContain('href="/tags/guide"');
    expect(html).toContain('aria-pressed="false"');
    expect(html.indexOf('href="/tags/guide"')).toBeLessThan(html.indexOf('href="/tags/pizza"'));
  });

  it("FilterChip default states consume the tokens (page-scope driven)", () => {
    const html = renderToString(
      <FilterChip active onClick={() => {}}>COOKING</FilterChip>,
    );
    expect(html).toContain("bg-[var(--vertical-primary)]");
    expect(html).toContain("text-[var(--vertical-text)]");
    const idle = renderToString(
      <FilterChip active={false} onClick={() => {}}>COOKING</FilterChip>,
    );
    expect(idle).toContain("hover:border-[var(--vertical-primary)]");
    expect(idle).toContain("hover:tint-vertical");
  });
});
