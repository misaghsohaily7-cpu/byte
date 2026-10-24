/**
 * recipe-card-d1.test.tsx (D1) — public recipe card: no filename sticker, a
 * tinted placeholder panel instead of the "Z" logo, and no kcal chip at zero
 * coverage.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({ lang: "fa" as const, isFa: true, dir: "rtl" as const, t: (_b: string, k: string) => k }),
}));
vi.mock("@/context/favorites-context", () => ({
  useFavorites: () => ({ isFavorite: () => false, toggleFavorite: vi.fn(), count: 0 }),
}));

import { ContentProvider } from "@/data/client";
import type { RecipeFamily } from "@/data/client";
import type { RecipeFamilyCalorieSummary } from "@/lib/recipe-nutrition";
import { RecipeCard } from "./recipe-card";

const content = {
  verticals: [{ id: "cooking", color: "cooking", name_fa: "آشپزی", name_en: "Cooking" }],
  ingredients: [],
  tags: [{ id: "pizza", slug: "pizza", name_fa: "پیتزا", name_en: "Pizza" }],
  recipes: [],
  articles: [],
  products: [],
} as never;

const family = (image: string): RecipeFamily =>
  ({
    slug: "barbari-bread",
    title_fa: "نان بربری",
    title_en: "Barbari Bread",
    description_fa: "",
    description_en: "",
    vertical: "cooking",
    category: "نان",
    difficulty: "easy",
    prep_min: 10,
    cook_min: 20,
    image,
    tags: ["pizza"],
    variations: [],
  }) as never as RecipeFamily;

const summary = (covered: number): RecipeFamilyCalorieSummary => ({
  minPerServingKcal: covered > 0 ? 62.5 : null,
  maxPerServingKcal: covered > 0 ? 100 : null,
  partial: covered < 4,
  coverage: { covered, total: 4 },
});

const render = (image: string, covered: number) =>
  renderToString(
    <ContentProvider content={content}>
      <RecipeCard recipe={family(image)} nutrition={summary(covered)} />
    </ContentProvider>,
  );

describe("D1 — RecipeCard public cleanup", () => {
  it("no filename sticker on the card", () => {
    expect(render("/img/barbari.svg", 4)).not.toContain(".SVG");
  });

  it("placeholder image → vertical-tinted panel, never the Z logo", () => {
    const html = render("/logo.svg", 4);
    expect(html).not.toContain("/logo.svg");
    expect(html).toContain("bg-[var(--vertical-muted)]");
  });

  it("real image still renders an <img>", () => {
    expect(render("/img/barbari.svg", 4)).toContain("/img/barbari.svg");
  });

  it("shows an accessible empty heart for the recipe family", () => {
    const html = render("/img/barbari.svg", 0);
    expect(html).toContain('aria-label="افزودن به علاقه‌مندی‌ها"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('data-favorite-active="false"');
  });

  it("zero nutrition coverage → no kcal chip", () => {
    expect(render("/img/barbari.svg", 0)).not.toContain("kcal");
  });

  it("full coverage → kcal chip present", () => {
    expect(render("/img/barbari.svg", 4)).toContain("۶۲٫۵ تا ۱۰۰ کیلوکالری / سروینگ");
  });

  it("recipe tag chips align with Persian UI and link to the registry page", () => {
    const html = render("/img/barbari.svg", 0);
    expect(html).toContain('dir="rtl" class="mt-3 flex flex-wrap justify-start gap-1.5"');
    expect(html).toContain('href="/tags/pizza"');
    expect(html).toContain("#پیتزا");

    const tagLink = html.indexOf('href="/tags/pizza"');
    expect(html.lastIndexOf("</a>", tagLink)).toBeGreaterThan(html.indexOf('href="/recipes/barbari-bread"'));
  });
});
