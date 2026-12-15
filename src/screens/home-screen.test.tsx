import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.ComponentProps<"a">) => (
    <a href={String(href)} {...props}>{children}</a>
  ),
}));
vi.mock("next/image", () => ({
  default: (props: React.ComponentProps<"img">) => <img {...props} alt={props.alt ?? ""} />,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    isFa: true,
    lang: "fa",
    t: (block: Record<string, string>, key: string) => block[`${key}_fa`] ?? block[key] ?? key,
  }),
}));
vi.mock("@/components/retro/playlist-shelf", () => ({ PlaylistShelf: () => null }));
vi.mock("@/components/retro/recipe-card", () => ({
  RecipeCard: ({ recipe }: { recipe: { slug: string; title_fa: string } }) => (
    <div data-recipe-card={recipe.slug}>{recipe.title_fa}</div>
  ),
}));
vi.mock("@/components/retro/article-card", () => ({
  ArticleCard: ({ article }: { article: { slug: string } }) => (
    <div data-article-card={article.slug} />
  ),
}));
vi.mock("@/components/retro/product-card", () => ({
  ProductCard: ({ product }: { product: { slug: string } }) => (
    <div data-product-card={product.slug} />
  ),
}));

const sampleVerticals = ["cooking", "coffee", "bakery", "pastry", "drinks", "health"].map((id) => ({
  id,
  name_fa: `دنیای ${id}`,
  name_en: id,
  color: "mustard" as const,
  tagline_fa: `تگ‌لاین ${id}`,
  tagline_en: `${id} tagline`,
  subtitle_fa: "",
  subtitle_en: "",
}));

const sampleRecipe = {
  slug: "barbari-bread",
  title_fa: "نان بربری",
  title_en: "Barbari Bread",
  description_fa: "نان سنتی تنوری",
  description_en: "Traditional hearth bread",
  category: "نان",
  vertical: "bakery",
  difficulty: "medium" as const,
  prep_min: 25,
  cook_min: 15,
  rest_min: 60,
  servings: 4,
  image: "/img/barbari.webp",
  variationCount: 3,
  featured: true,
  tags: [],
};

vi.mock("@/data/client", () => ({
  useContent: () => ({
    getVerticals: () => sampleVerticals,
    getVertical: (id: string) => sampleVerticals.find((v) => v.id === id),
    getRecipes: (vertical?: string) => (vertical === "bakery" ? [sampleRecipe] : []),
    getArticles: () => [],
    getLatestArticles: () => [{ slug: "fermentation-notes" }],
    getProducts: () => [],
    getRandomVariation: () => null,
    getDataStats: () => ({ families: 446, variations: 710, articles: 52, worlds: 6 }),
  }),
  UI: {
    home: {
      kicker_fa: "بایت · دستور پخت و فرهنگ آشپزی",
      hero_title_fa: "دستور پخت‌های دقیق و امتحان‌شده برای آشپزی هر روز",
      hero_sub_fa: "توضیح صفحه اصلی",
      hero_search_ph_fa: "جست‌وجوی دستور، مادهٔ اولیه یا موضوع...",
      hero_search_btn_fa: "جست‌وجو",
      cta_recipes_fa: "دیدن دستورها",
      random_fa: "چی بپزم؟",
      random_aria_fa: "پیشنهاد شانسی: نمایش یک دستور تصادفی",
      featured_title_fa: "دستور برگزیدهٔ امروز",
      see_recipe_fa: "دیدن دستور",
      variations_label_fa: "نسخه‌ها",
      worlds_title_fa: "بخش‌های بایت",
      recipes_count_fa: "دستور",
      explore_vertical_fa: "مشاهدهٔ این بخش",
      latest_fa: "تازه‌های مجله",
    },
    about: {
      title_fa: "درباره بایت",
      lede_fa: "معرفی بایت",
      stats_title_fa: "آمار بایت",
      stat_families_fa: "دستور پخت",
      stat_variations_fa: "نسخه‌ها",
      stat_articles_fa: "مقاله و یادداشت",
    },
    shop: { title_fa: "فروشگاه بایت", sub_fa: "محصولات", empty_fa: "خالی" },
    tools: { title_fa: "ابزارها", sub_fa: "محاسبه‌گرها" },
  },
}));

import { HomeScreen } from "./home-screen";
import { HomeDynamicSections } from "./home-dynamic-sections";

describe("Step 2 — Homepage SSR contract", () => {
  it("renders hero search bar, quick search chips, clean spotlight, and compact 6-column world grid", () => {
    const html = renderToString(<HomeScreen featuredRecipe={sampleRecipe} />).replace(/<!-- -->/g, "");

    expect(html).toContain('role="search"');
    expect(html).toContain('placeholder="جست‌وجوی دستور، مادهٔ اولیه یا موضوع..."');
    expect(html).toContain('href="/search?q=%D9%86%D8%A7%D9%86"');
    expect(html).toContain('href="/search?q=%D9%BE%DB%8C%D8%AA%D8%B2%D8%A7"');
    expect(html).toContain("lg:grid-cols-6");
    expect(html).toContain("۴۴۶ دستور پخت · ۷۱۰ نسخه‌ها · ۵۲ مقاله و یادداشت");
    expect(html).not.toContain("BYTE.FOOD / 01");
    expect(html).not.toContain("animate-blink");
  });

  it("renders curated 7-tool rail in HomeDynamicSections without demo newsletter", () => {
    const html = renderToString(
      <HomeDynamicSections
        recentRecipes={[sampleRecipe]}
        exploreVerticals={[{ vertical: sampleVerticals[0], recipes: [sampleRecipe] }]}
      />,
    ).replace(/<!-- -->/g, "");

    expect(html).toContain("pizza-dough");
    expect(html).toContain("nutrition-from-ingredients");
    expect(html).not.toContain("pasta-dough");
    expect(html).not.toContain("DEMO ONLY");
    expect(html).not.toContain("نسخه نمایشی");
  });

  it("keeps homepage brand identity unified without duplicate spotlight random CTA or legacy dark ink leaks", () => {
    const homeHtml = renderToString(<HomeScreen featuredRecipe={sampleRecipe} />).replace(/<!-- -->/g, "");
    const randomOccurrences = homeHtml.match(/چی بپزم؟/g) ?? [];
    expect(randomOccurrences).toHaveLength(1);

    const dynamicHtml = renderToString(
      <HomeDynamicSections
        recentRecipes={[sampleRecipe]}
        exploreVerticals={[{ vertical: sampleVerticals[0], recipes: [sampleRecipe] }]}
      />,
    ).replace(/<!-- -->/g, "");

    expect(dynamicHtml).toContain("bg-panel-dark");
    expect(dynamicHtml).not.toContain("from-ink/90");
    expect(dynamicHtml).not.toContain("BYTE · CURATED");
    expect(dynamicHtml).toContain("انتخاب بایت");
    expect(dynamicHtml).toContain(">۱<");
  });
});
