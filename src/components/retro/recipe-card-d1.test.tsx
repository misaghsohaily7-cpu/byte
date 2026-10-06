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

import { ContentProvider } from "@/data/client";
import type { RecipeFamily } from "@/data/client";
import type { RecipeCalorieSummary } from "@/lib/recipe-nutrition";
import { RecipeCard } from "./recipe-card";

const content = {
  verticals: [{ id: "cooking", color: "cooking", name_fa: "آشپزی", name_en: "Cooking" }],
  ingredients: [],
  tags: [],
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
    tags: [],
    variations: [],
  }) as never as RecipeFamily;

const summary = (covered: number): RecipeCalorieSummary => ({
  kcal: covered > 0 ? 250 : 0,
  perServingKcal: covered > 0 ? 62.5 : null,
  partial: covered > 0,
  coverage: { covered, total: 4 },
  timeMin: 30,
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

  it("zero nutrition coverage → no kcal chip", () => {
    expect(render("/img/barbari.svg", 0)).not.toContain("kcal");
  });

  it("full coverage → kcal chip present", () => {
    expect(render("/img/barbari.svg", 4)).toContain("250 kcal");
  });
});
