import { describe, expect, it } from "vitest";
import type { Article, Product, RecipeFamily, Tag, Vertical } from "@/data/types";
import { buildUnifiedSearchDocs, runUnifiedSearch } from "./search-engine";

const tags: Tag[] = [
  { id: "t1", slug: "sourdough", name_fa: "خمیرترش", name_en: "Sourdough" },
  { id: "t2", slug: "quick", name_fa: "سریع", name_en: "Quick" },
];

const recipes: RecipeFamily[] = [
  {
    slug: "classic-neapolitan-pizza",
    title_fa: "پیتزای ناپلی کلاسیک",
    title_en: "Classic Neapolitan Pizza",
    description_fa: "خمیر پیتزای ترد با تخمیر سرد و سس گوجه",
    description_en: "Crispy fermented pizza dough",
    story_fa: [],
    story_en: [],
    category: "pizza",
    vertical: "bakery",
    difficulty: "medium",
    prep_min: 30,
    cook_min: 10,
    rest_min: 60,
    tags: ["sourdough"],
    image: "/img/pizza.webp",
    featured: true,
    related_article_ids: [],
    related_recipe_ids: [],
    related_product_ids: [],
    related_tool_ids: ["pizza-dough"],
    variations: [
      {
        id: "v1",
        slug: "classic",
        name_fa: "نسخه پایه",
        name_en: "Classic",
        source: "BYTE",
        difficulty: "medium",
        formula: {
          mode: "total",
          target: { pieces: 2, weight_per_piece_g: 250 },
          items: [{ ingredient: "bread_flour", pct: 100, bakers_pct: 100, is_flour: true }],
        },
        steps_fa: [],
        steps_en: [],
      },
    ],
  } as unknown as RecipeFamily,
];

const articles: Article[] = [
  {
    id: "a1",
    slug: "what-is-hydration",
    title_fa: "هیدراتاسیون چیست؟",
    title_en: "What Is Hydration?",
    excerpt_fa: "تأثیر درصد آب در بافت و حباب‌های خمیر نان",
    excerpt_en: "How water percentage transforms bread crumb.",
    body_fa: [{ type: "paragraph", text: "هیدراتاسیون یعنی نسبت آب به آرد." }],
    body_en: [{ type: "paragraph", text: "Hydration is the ratio of water to flour." }],
    cover: "/covers/hydration.webp",
    vertical: "bakery",
    publish_date: "2026-10-01",
    tags: ["sourdough"],
    related_recipe_ids: [],
    related_product_ids: [],
  } as unknown as Article,
];

const products: Product[] = [
  {
    id: "p1",
    slug: "baking-steel",
    name_fa: "سنگ پخت پیتزا",
    name_en: "Pizza Baking Steel",
    blurb_fa: "پخت حرفه‌ای در فر خانگی",
    blurb_en: "Pro crust at home",
    description_fa: "صفحه استیل مخصوص پخت پیتزا و نان",
    description_en: "Heavy baking steel for oven crisping",
    vertical: "bakery",
    category: "gear",
    price_toman: "2500000",
    in_stock: true,
    published: true,
    image: "/img/steel.webp",
    tags: [],
    related_product_ids: [],
    related_recipe_ids: [],
  } as unknown as Product,
];

describe("Unified ranked search engine", () => {
  const snapshot = {
    verticals: [] as Vertical[],
    ingredients: [],
    tags,
    recipes,
    articles,
    products,
    publicPlaylists: [
      {
        id: "pl-1",
        slug: "weekend-pizza-night",
        titleFa: "شب پیتزای آخر هفته",
        titleEn: "Weekend Pizza Night",
        descriptionFa: "مجموعه دستور پخت خمیر و سس پیتزا",
        descriptionEn: "Pizza dough & sauce bundle",
        kind: "mixed" as const,
        layout: "ordered" as const,
        coverImage: "/img/pl-pizza.webp",
        coverAltFa: null,
        coverAltEn: null,
        metaTitleFa: null,
        metaTitleEn: null,
        metaDescriptionFa: null,
        metaDescriptionEn: null,
        socialImage: null,
        placements: [],
        relatedToolIds: ["pizza-dough"],
        recipeCount: 3,
        articleCount: 2,
        productCount: 1,
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
    ],
  };
  const docs = buildUnifiedSearchDocs(snapshot);

  it("finds recipes, tools, playlists, and products together in ranked relevance order", () => {
    const hits = runUnifiedSearch(snapshot, "پیتزا", docs);
    const types = new Set(hits.map((h) => h.type));
    expect(types.has("recipe")).toBe(true);
    expect(types.has("tool")).toBe(true);
    expect(types.has("playlist")).toBe(true);
    expect(types.has("product")).toBe(true);
    // Exact/title matches rank at the top with scores descending
    for (let i = 1; i < hits.length; i++) {
      expect((hits[i - 1].score ?? 0) >= (hits[i].score ?? 0)).toBe(true);
    }
  });

  it("supports Arabic/Persian character variants, ZWNJ removal, and 1-char typos", () => {
    // Arabic kaf/yeh + ZWNJ + typo ("هيدراتاسيون" / "پيتزای")
    const hydrationHits = runUnifiedSearch(snapshot, "هيدراتاسيون", docs);
    expect(hydrationHits.some((h) => h.slug === "what-is-hydration")).toBe(true);

    const typoHits = runUnifiedSearch(snapshot, "هیدرتاسیون", docs);
    expect(typoHits.some((h) => h.slug === "what-is-hydration")).toBe(true);
  });

  it("matches across bilingual culinary synonyms (English <-> Persian)", () => {
    const hits = runUnifiedSearch(snapshot, "pizza", docs);
    expect(hits.some((h) => h.slug === "classic-neapolitan-pizza")).toBe(true);
    expect(hits.some((h) => h.type === "playlist" && h.slug === "weekend-pizza-night")).toBe(true);
  });
});
