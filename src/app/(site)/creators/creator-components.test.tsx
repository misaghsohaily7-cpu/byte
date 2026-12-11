/**
 * creator-components.test.tsx (I3) — SSR of the public creator hero, stats,
 * grid and bottom CTA (the decidable layer in this jsdom-free repo).
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SessionProvider } from "next-auth/react";

vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    lang: "fa" as const,
    isFa: true,
    dir: "rtl" as const,
    t: (_b: string, k: string) => k,
  }),
}));

import { ContentProvider } from "@/data/client";
import { FavoritesProvider } from "@/context/favorites-context";
import type { RecipeFamily } from "@/data/client";
import { dataVertical } from "@/lib/vertical-colors";
import { CreatorHero } from "./[handle]/components/creator-hero";
import { CreatorStats } from "./[handle]/components/creator-stats";
import { CreatorRecipes } from "./[handle]/components/creator-recipes";
import { BottomCta } from "./[handle]/components/bottom-cta";
import type { CreatorPublic } from "./[handle]/creator-types";

const content = {
  verticals: [{ id: "cooking", color: "cooking", name_fa: "آشپزی", name_en: "Cooking" }],
  ingredients: [],
  tags: [],
  recipes: [],
  articles: [],
  products: [],
} as never;

const creator: CreatorPublic = {
  id: "u1",
  name: "Chef Test",
  username: "chef_test",
  instagramHandle: "chef_test",
  instagramFollowers: 50000,
  bioFa: "سرآشپز و تولیدکننده محتوای غذایی",
  bioEn: "Chef and food content creator",
  avatar: "/uploads/avatar.jpg",
  specialty: "cooking",
  isVerified: true,
  activityTier: "bronze",
};

const recipe = (slug: string, titleFa: string): RecipeFamily =>
  ({
    slug,
    title_fa: titleFa,
    title_en: slug,
    description_fa: "",
    description_en: "",
    vertical: "cooking",
    category: "غذا",
    difficulty: "easy",
    prep_min: 10,
    cook_min: 20,
    image: "/x.svg",
    tags: [],
    variations: [],
  }) as never as RecipeFamily;

/** SSR inside the ContentProvider + strip React's <!-- --> text splits. */
const render = (node: React.ReactNode): string =>
  renderToString(
    <SessionProvider session={null}>
      <ContentProvider content={content}>
        <FavoritesProvider>{node}</FavoritesProvider>
      </ContentProvider>
    </SessionProvider>,
  ).replace(/<!-- -->/g, "");

describe("I3 — CreatorHero (SSR)", () => {
  it("1. renders avatar, name, handle and the verified badge", () => {
    const out = render(<CreatorHero creator={creator} recipeCount={3} />);
    expect(out).toContain("/uploads/avatar.jpg");
    expect(out).toContain("Chef Test");
    expect(out).toContain("@chef_test");
    expect(out).toContain("حساب اینستاگرام بررسی‌شده توسط بایت");
    expect(out).toContain("50K دنبال‌کننده");
  });

  it("2. shows both bios", () => {
    const out = render(<CreatorHero creator={creator} recipeCount={3} />);
    expect(out).toContain("سرآشپز و تولیدکننده محتوای غذایی");
    expect(out).toContain("Chef and food content creator");
  });

  it("21. the Instagram CTA opens in a new tab", () => {
    const out = render(<CreatorHero creator={creator} recipeCount={3} />);
    expect(out).toContain("https://instagram.com/chef_test");
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain("دیدن 3 دستور");
  });
});

describe("I3 — CreatorStats (SSR)", () => {
  it("3. shows recipe count, followers and specialty", () => {
    const out = render(<CreatorStats creator={creator} recipeCount={24} />);
    expect(out).toContain("24");
    expect(out).toContain("50K");
    expect(out).toContain("دستورهای منتشرشده");
    expect(out).toContain("دنبال‌کننده‌ها");
    expect(out).toContain("حوزهٔ اعلام‌شده");
    expect(out).toContain("آشپزی"); // FA specialty label
  });
});

describe("I3 — CreatorRecipes (SSR)", () => {
  it("4. renders a card per recipe", () => {
    const out = render(
      <CreatorRecipes recipes={[recipe("nan", "نان"), recipe("kuku", "کوکو")]} nutritionIndex={{}} />,
    );
    expect(out).toContain("نان");
    expect(out).toContain("کوکو");
    expect((out.match(/data-vertical=/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it("renders an empty state when there are no published recipes", () => {
    const out = render(<CreatorRecipes recipes={[]} nutritionIndex={{}} />);
    expect(out).toContain("هنوز دستوری برای نمایش منتشر نشده است.");
  });
});

describe("I3 — BottomCta (SSR)", () => {
  it("7. renders the Instagram follow link in a new tab", () => {
    const out = render(<BottomCta creator={creator} />);
    expect(out).toContain("دیدن صفحهٔ اینستاگرام");
    expect(out).toContain("https://instagram.com/chef_test");
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain("(50K دنبال‌کننده)");
  });
});

describe("I3 — vertical theming token", () => {
  it("8. dataVertical scopes the page to the creator's specialty color", () => {
    expect(dataVertical("cooking")).toEqual({ "data-vertical": "cooking" });
    expect(dataVertical("")).toEqual({ "data-vertical": "mustard" });
  });
});

describe("bidi direction on bilingual profile copy", () => {
  it("uses the selected Persian locale for the creator's closing action", () => {
    const out = render(<BottomCta creator={creator} />);
    expect(out).toContain('dir="rtl"');
    expect(out).toContain("دستورهای بیشتر این سازنده");
  });

  it("the creator grid empty state follows the selected Persian locale", () => {
    const out = render(<CreatorRecipes recipes={[]} nutritionIndex={{}} />);
    expect(out).toContain('dir="rtl"');
    expect(out).toContain("هنوز دستوری برای نمایش منتشر نشده است.");
  });
});
