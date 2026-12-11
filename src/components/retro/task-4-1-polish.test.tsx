import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    lang: "fa" as const,
    isFa: true,
    dir: "rtl" as const,
    t: (_b: unknown, k: string) => {
      if (k === "badge_club") return "بایت کلاب";
      if (k === "badge_pro") return "استودیو";
      return k;
    },
  }),
}));

vi.mock("@/context/favorites-context", () => ({
  useFavorites: () => ({ isFavorite: () => false, toggleFavorite: vi.fn(), count: 0 }),
}));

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

vi.mock("@/components/layout/page-hero", () => ({
  PageHero: ({ title }: { title: string }) => <div data-page-hero="">{title}</div>,
}));

import { ContentProvider, type Product, type RecipeFamily } from "@/data/client";
import { ProductCard } from "./product-card";
import { RecipeCard } from "./recipe-card";
import { ToolsScreen } from "@/screens/tools-screen";

const content = {
  verticals: [{ id: "bakery", color: "mustard", name_fa: "نانوایی", name_en: "Bakery" }],
  ingredients: [],
  tags: [],
  recipes: [],
  articles: [],
  products: [],
} as never;

const baseProduct: Product = {
  slug: "pullman-pan",
  name_fa: "قالب نان پولمن",
  name_en: "Pullman Loaf Pan",
  blurb_fa: "قالب درب‌دار سنگین",
  blurb_en: "Heavy-duty lidded pan",
  vertical: "bakery",
  price_fa: "۱٬۲۰۰٬۰۰۰ تومان",
  price_en: "1,200,000 Toman",
  price_toman: "1200000",
  in_stock: true,
  sku: "PAN-01",
  tags: [],
  image: "",
  images: [],
  related_recipe_ids: [],
  related_article_ids: [],
  related_product_ids: [],
  published: true,
};

const baseRecipe: RecipeFamily = {
  slug: "sourdough-country",
  title_fa: "نان خمیرترش روستایی",
  title_en: "Country Sourdough",
  description_fa: "توضیح",
  description_en: "Desc",
  vertical: "bakery",
  category: "نان",
  difficulty: "medium",
  prep_min: 30,
  cook_min: 45,
  story_fa: [],
  story_en: [],
  image: "/img/bread.webp",
  tags: [],
  variations: [],
  related_recipe_ids: [],
  related_article_ids: [],
  related_product_ids: [],
};

describe("Task 4.1 — ProductCard & RecipeCard polish", () => {
  it("ProductCard renders cover photo when provided and falls back to vertical-muted panel otherwise", () => {
    const withPhoto = renderToString(
      <ContentProvider content={content}>
        <ProductCard product={{ ...baseProduct, image: "/uploads/pan.webp" }} />
      </ContentProvider>,
    );
    expect(withPhoto).toContain("<img");
    expect(withPhoto).toContain("%2Fuploads%2Fpan.webp");

    const withoutPhoto = renderToString(
      <ContentProvider content={content}>
        <ProductCard product={baseProduct} />
      </ContentProvider>,
    );
    expect(withoutPhoto).toContain("bg-[var(--vertical-muted)]");
    expect(withoutPhoto).not.toContain("<img");
  });

  it("RecipeCard displays membership badge for club/pro access tiers and omits it for public", () => {
    const publicHtml = renderToString(
      <ContentProvider content={content}>
        <RecipeCard recipe={baseRecipe} />
      </ContentProvider>,
    );
    expect(publicHtml).not.toContain("بایت کلاب");
    expect(publicHtml).not.toContain("استودیو");

    const clubHtml = renderToString(
      <ContentProvider content={content}>
        <RecipeCard recipe={{ ...baseRecipe, access_level: "club" }} />
      </ContentProvider>,
    );
    expect(clubHtml).toContain("بایت کلاب");

    const proHtml = renderToString(
      <ContentProvider content={content}>
        <RecipeCard recipe={{ ...baseRecipe, access_level: "pro" }} />
      </ContentProvider>,
    );
    expect(proHtml).toContain("استودیو");
  });

  it("ProductCard drops the heavy black top bar and redundant view link", () => {
    const html = renderToString(
      <ContentProvider content={content}>
        <ProductCard product={baseProduct} />
      </ContentProvider>,
    );
    expect(html).not.toContain("bg-ink px-3 py-2");
    expect(html).not.toContain(">VIEW<");
    expect(html).not.toContain(">مشاهده<");
    expect(html).toContain("font-body text-xs font-medium");
  });

  it("RecipeCard renders localized variation digits and Estedad typography on Persian CTA", () => {
    const html = renderToString(
      <ContentProvider content={content}>
        <RecipeCard recipe={{ ...baseRecipe, variations: [{ slug: "v1" }, { slug: "v2" }, { slug: "v3" }] as never }} />
      </ContentProvider>,
    );
    expect(html).toContain(">۳<");
    expect(html).toContain("font-body text-xs font-bold");
  });

  it("ToolsScreen uses 3-column grid, h3 card titles, and removes black chrome title bars", () => {
    const html = renderToString(
      <ContentProvider content={content}>
        <ToolsScreen
          toolPolicies={{
            "pizza-dough": {
              showInHub: true,
              showOnRecipe: true,
              status: "active",
              usageEnabled: true,
              minAccessLevel: "public",
              lockMessageFa: "",
              lockMessageEn: "",
              ctaFa: "",
              ctaEn: "",
            },
          }}
          featurePolicies={{}}
          accessLevel="public"
        />
      </ContentProvider>,
    );
    expect(html).toContain("lg:grid-cols-3");
    expect(html).toContain("<h3");
    expect(html).not.toContain("bg-ink px-3 py-2");
    expect(html).not.toContain("PIZZA.CALC");
  });
});
