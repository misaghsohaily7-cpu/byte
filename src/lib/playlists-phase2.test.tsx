import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { playlistWriteSchema } from "./playlists";

const mockRecipes = new Map([
  [
    "barbari-bread",
    {
      slug: "barbari-bread",
      title_fa: "نان بربری",
      title_en: "Barbari Bread",
      vertical: "bakery",
      image: "/uploads/barbari.webp",
      variations: [{ id: "v1", slug: "classic", name_fa: "کلاسیک", name_en: "Classic" }],
    },
  ],
]);

const mockProducts = new Map([
  [
    "pizza-steel",
    {
      slug: "pizza-steel",
      name_fa: "سنگ پخت استیل",
      name_en: "Baking Steel",
      in_stock: true,
      price_toman: "2500000",
    },
  ],
  [
    "dough-scraper",
    {
      slug: "dough-scraper",
      name_fa: "کاردک خمیر",
      name_en: "Dough Scraper",
      in_stock: true,
      price_toman: "180000",
    },
  ],
  [
    "out-of-stock-peel",
    {
      slug: "out-of-stock-peel",
      name_fa: "پاروی چوبی",
      name_en: "Wooden Peel",
      in_stock: false,
      price_toman: "900000",
    },
  ],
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

vi.mock("@/components/layout/breadcrumbs", () => ({
  Breadcrumbs: () => <nav data-breadcrumbs="" />,
}));

vi.mock("@/components/retro/recipe-card", () => ({
  RecipeCard: ({ recipe }: { recipe: { title_fa: string } }) => (
    <article data-recipe-card="">{recipe.title_fa}</article>
  ),
}));

vi.mock("@/components/retro/article-card", () => ({
  ArticleCard: ({ article }: { article: { title_fa: string } }) => (
    <article data-article-card="">{article.title_fa}</article>
  ),
}));

vi.mock("@/components/retro/product-card", () => ({
  ProductCard: ({ product }: { product: { name_fa: string } }) => (
    <article data-product-card="">{product.name_fa}</article>
  ),
}));

vi.mock("@/data/client", async () => {
  const actual = await vi.importActual<typeof import("@/data/client")>("@/data/client");
  return {
    ...actual,
    useContent: () => ({
      getRecipeBySlug: (slug: string) => mockRecipes.get(slug),
      getArticleBySlug: () => undefined,
      getProductBySlug: (slug: string) => mockProducts.get(slug),
    }),
  };
});

import { PlaylistsScreen } from "@/screens/playlists-screen";
import type { PublicPlaylistDetail } from "@/lib/repositories/playlists";

const baseDetail: PublicPlaylistDetail = {
  id: "pl-1",
  slug: "bread-kit",
  titleFa: "کیت کامل نان‌پزی خانگی",
  titleEn: "Home Bread Baking Kit",
  descriptionFa: "هر آنچه برای اولین نان خانگی نیاز دارید.",
  descriptionEn: "Everything you need for your first home loaf.",
  kind: "mixed",
  layout: "ordered",
  coverImage: null,
  coverAltFa: null,
  coverAltEn: null,
  metaTitleFa: null,
  metaTitleEn: null,
  metaDescriptionFa: null,
  metaDescriptionEn: null,
  socialImage: null,
  relatedToolIds: ["bread-scaler"],
  recipeCount: 1,
  articleCount: 0,
  productCount: 3,
  updatedAt: "2026-12-05T10:00:00.000Z",
  placements: [],
  items: [
    {
      id: "it-1",
      position: 0,
      kind: "recipe",
      slug: "barbari-bread",
      badgeFa: "شروع پیشنهادی",
      badgeEn: "Start here",
      noteFa: "اول این دستور را با آرد نول امتحان کن.",
      noteEn: "Start with high-protein bread flour.",
    },
    {
      id: "it-2",
      position: 1,
      kind: "product",
      slug: "pizza-steel",
      badgeFa: null,
      badgeEn: null,
      noteFa: "برای کف ترد ضروری است.",
      noteEn: null,
    },
    {
      id: "it-3",
      position: 2,
      kind: "product",
      slug: "dough-scraper",
      badgeFa: null,
      badgeEn: null,
      noteFa: null,
      noteEn: null,
    },
    {
      id: "it-4",
      position: 3,
      kind: "product",
      slug: "out-of-stock-peel",
      badgeFa: null,
      badgeEn: null,
      noteFa: null,
      noteEn: null,
    },
  ],
};

describe("playlist Phase 2 schema and UI", () => {
  it("accepts editorial item metadata, relatedToolIds, and expanded placement slots", () => {
    const parsed = playlistWriteSchema.safeParse({
      slug: "artisan-bread-pack",
      titleFa: "پکیج نان سنتی",
      titleEn: "Artisan Bread Pack",
      kind: "mixed",
      layout: "ordered",
      relatedToolIds: ["bread-scaler", "hydration-adjuster"],
      published: true,
      placements: [
        { slot: "recipes", position: 0, enabled: true },
        { slot: "log", position: 1, enabled: true },
        { slot: "shop", position: 2, enabled: true },
      ],
      items: [
        {
          type: "recipe",
          contentId: "rec-1",
          badgeFa: "مبتدی",
          badgeEn: "Beginner",
          noteFa: "نکته کلیدی تخمیر",
          noteEn: "Key fermentation tip",
        },
        {
          type: "product",
          contentId: "prod-1",
          badgeFa: "کیت",
        },
      ],
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.relatedToolIds).toEqual(["bread-scaler", "hydration-adjuster"]);
    expect(parsed.data.placements.map((p) => p.slot)).toEqual(["recipes", "log", "shop"]);
    expect(parsed.data.items[0].badgeFa).toBe("مبتدی");
    expect(parsed.data.items[0].noteFa).toBe("نکته کلیدی تخمیر");
  });

  it("renders item editorial badge/note, shoppable kit CTA for >=2 in-stock items, and related tools", () => {
    const html = renderToString(<PlaylistsScreen slug="bread-kit" playlist={baseDetail} />);

    expect(html).toContain("شروع پیشنهادی");
    expect(html).toContain("اول این دستور را با آرد نول امتحان کن.");
    expect(html).toContain("برای کف ترد ضروری است.");
    expect(html).toContain("افزودن کل کیت به سبد خرید");
    expect(html).toContain("2 محصول موجود");
    expect(html).toContain('href="/tools/bread-scaler"');
    expect(html).toContain("مقیاس‌گر نان");
  });

  it("omits shoppable kit CTA when fewer than 2 in-stock priced products exist", () => {
    const html = renderToString(
      <PlaylistsScreen
        slug="bread-kit"
        playlist={{
          ...baseDetail,
          items: [baseDetail.items[0], baseDetail.items[1], baseDetail.items[3]],
        }}
      />,
    );

    expect(html).not.toContain("افزودن کل کیت به سبد خرید");
    expect(html).toContain("شروع پیشنهادی");
  });
});
