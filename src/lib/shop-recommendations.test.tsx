import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Product, RecipeFamily } from "@/data/types";
import {
  computeFreeShippingProgress,
  isPurchasableProduct,
  pickCartCrossSellProducts,
} from "./shop-recommendations";

const sampleProducts = vi.hoisted<Product[]>(() => [
  {
    slug: "pizza-stone",
    name_fa: "سنگ پیتزا",
    name_en: "Pizza Stone",
    blurb_fa: "سنگ پخت حرارتی",
    blurb_en: "Thermal baking stone",
    in_stock: true,
    price_toman: "1200000",
    vertical: "bakery",
    tags: ["pizza", "baking"],
    published: true,
    related_recipe_ids: [],
    related_article_ids: [],
    related_product_ids: ["wooden-peel"],
  },
  {
    slug: "wooden-peel",
    name_fa: "پاروی چوبی پیتزا",
    name_en: "Wooden Pizza Peel",
    blurb_fa: "پاروی سبک انتقال خمیر",
    blurb_en: "Lightweight launch peel",
    in_stock: true,
    price_toman: "650000",
    vertical: "bakery",
    tags: ["pizza"],
    published: true,
    related_recipe_ids: [],
    related_article_ids: [],
    related_product_ids: [],
  },
  {
    slug: "dough-scraper",
    name_fa: "کاردک خمیر",
    name_en: "Dough Scraper",
    blurb_fa: "کاردک استیل",
    blurb_en: "Steel scraper",
    in_stock: true,
    price_toman: "180000",
    vertical: "bakery",
    tags: ["baking"],
    published: true,
    related_recipe_ids: [],
    related_article_ids: [],
    related_product_ids: [],
  },
  {
    slug: "pour-over-kettle",
    name_fa: "کتری قوگردن",
    name_en: "Gooseneck Kettle",
    blurb_fa: "کتری دماسنج‌دار",
    blurb_en: "Pour-over kettle",
    in_stock: true,
    price_toman: "2100000",
    vertical: "coffee",
    tags: ["coffee"],
    published: true,
    related_recipe_ids: [],
    related_article_ids: [],
    related_product_ids: [],
  },
  {
    slug: "out-of-stock-item",
    name_fa: "ترازو ناموجود",
    name_en: "Out of stock scale",
    blurb_fa: "ناموجود",
    blurb_en: "Unavailable",
    in_stock: false,
    price_toman: "900000",
    vertical: "bakery",
    tags: ["pizza"],
    published: true,
    related_recipe_ids: [],
    related_article_ids: [],
    related_product_ids: [],
  },
]);

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.ComponentProps<"a">) => (
    <a href={String(href)} {...props}>{children}</a>
  ),
}));

vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    isFa: true,
    lang: "fa",
    t: (block: Record<string, string>, key: string) =>
      block?.[`${key}_fa`] ?? block?.[key] ?? key,
  }),
}));

vi.mock("@/context/cart-context", () => ({
  useOptionalCart: () => ({
    items: [],
    qtyOf: () => 0,
    add: vi.fn(),
    setQty: vi.fn(),
  }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@/components/retro/article-card", () => ({
  ArticleCard: () => null,
}));

vi.mock("@/components/retro/recipe-card", () => ({
  RecipeCard: () => null,
}));

vi.mock("@/components/retro/product-card", () => ({
  ProductCard: ({ product }: { product: { name_fa: string } }) => (
    <article data-product-card="">{product.name_fa}</article>
  ),
}));

vi.mock("@/components/retro/related-tools-section", () => ({
  RelatedToolsSection: () => null,
}));

vi.mock("@/data/client", async () => {
  const actual = await vi.importActual<typeof import("@/data/client")>("@/data/client");
  const bySlug = new Map(sampleProducts.map((p) => [p.slug, p]));
  return {
    ...actual,
    useContent: () => ({
      getArticleBySlug: () => undefined,
      getRecipeBySlug: () => undefined,
      getProductBySlug: (slug: string) => bySlug.get(slug),
    }),
  };
});

import { RecipeRelatedSections } from "@/components/recipe/recipe-related-sections";

describe("Phase 5 Commerce recommendations & kits", () => {
  it("ranks direct companions first and excludes cart/unavailable items", () => {
    const picks = pickCartCrossSellProducts({
      cartSlugs: ["pizza-stone"],
      allProducts: sampleProducts,
      limit: 3,
    });

    expect(picks.map((p) => p.slug)).toEqual([
      "wooden-peel",
      "dough-scraper",
      "pour-over-kettle",
    ]);
    expect(picks.some((p) => p.slug === "out-of-stock-item")).toBe(false);
    expect(isPurchasableProduct(sampleProducts[4])).toBe(false);
  });

  it("computes free-shipping remaining Toman and progress cleanly with BigInt", () => {
    const threshold = BigInt(2_000_000);
    expect(
      computeFreeShippingProgress({ subtotalToman: BigInt(0), thresholdToman: threshold }),
    ).toEqual({ remainingToman: BigInt(2_000_000), percent: 0, unlocked: false });

    expect(
      computeFreeShippingProgress({ subtotalToman: BigInt(1_500_000), thresholdToman: threshold }),
    ).toEqual({ remainingToman: BigInt(500_000), percent: 75, unlocked: false });

    expect(
      computeFreeShippingProgress({ subtotalToman: BigInt(2_000_000), thresholdToman: threshold }),
    ).toEqual({ remainingToman: BigInt(0), percent: 100, unlocked: true });

    expect(
      computeFreeShippingProgress({ subtotalToman: BigInt(2_500_000), thresholdToman: threshold }),
    ).toEqual({ remainingToman: BigInt(0), percent: 100, unlocked: true });
  });

  it("renders 1-click recipe gear kit CTA in RecipeRelatedSections when >=2 purchasable items exist", () => {
    const baseRecipe: RecipeFamily = {
      slug: "neapolitan-pizza",
      title_fa: "پیتزا ناپولیتن",
      title_en: "Neapolitan Pizza",
      vertical: "bakery",
      category: "pizza",
      difficulty: "medium",
      prep_min: 30,
      cook_min: 10,
      description_fa: "",
      description_en: "",
      story_fa: [],
      story_en: [],
      image: "",
      tags: [],
      variations: [],
      related_recipe_ids: [],
      related_article_ids: [],
      related_product_ids: ["pizza-stone", "wooden-peel"],
    };

    const htmlWithKit = renderToString(<RecipeRelatedSections recipe={baseRecipe} />);
    expect(htmlWithKit).toContain("افزودن همه تجهیزات به سبد");
    expect(htmlWithKit).toContain("سنگ پیتزا");
    expect(htmlWithKit).toContain("پاروی چوبی پیتزا");

    const htmlSingleItem = renderToString(
      <RecipeRelatedSections
        recipe={{ ...baseRecipe, related_product_ids: ["pizza-stone", "out-of-stock-item"] }}
      />,
    );
    expect(htmlSingleItem).not.toContain("افزودن همه تجهیزات به سبد");
  });
});
