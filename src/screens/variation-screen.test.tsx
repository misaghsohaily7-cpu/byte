import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.ComponentProps<"a">) => (
    <a href={String(href)} {...props}>{children}</a>
  ),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/recipes/barbari-bread/classic",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    isFa: true,
    lang: "fa",
    t: (block: Record<string, string>, key: string) => block[`${key}_fa`] ?? block[key] ?? key,
  }),
}));
vi.mock("@/context/favorites-context", () => ({
  useFavorites: () => ({ isFavorite: () => false, toggleFavorite: vi.fn(), count: 0 }),
}));
vi.mock("@/components/layout/breadcrumbs", () => ({
  Breadcrumbs: () => <div data-breadcrumbs="" />,
}));
vi.mock("@/components/retro/comments-section", () => ({
  CommentsSection: () => <div data-comments-section="" />,
}));
vi.mock("@/components/retro/recipe-rich-content", () => ({
  RecipeRichContent: () => <div data-rich-content="" />,
}));
vi.mock("@/components/recipe/recipe-related-sections", () => ({
  RecipeRelatedSections: () => null,
}));
vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

const sampleVariation = {
  id: "var-1",
  slug: "classic",
  name_fa: "کلاسیک",
  name_en: "Classic",
  source: "دفتر بایت",
  measure_mode: "bakers" as const,
  fermentation: { type: "room" as string, time_h: 2, temp_c: 24 },
  formula: {
    target: { pieces: 2, weight_per_piece_g: 450 },
    items: [
      { ingredient: "flour", bakers_pct: 100, is_flour: true },
      { ingredient: "water", bakers_pct: 70 },
    ],
  },
  steps: [
    { text_fa: "آرد و آب را مخلوط کنید", text_en: "Mix flour and water", timer_min: 5 },
    { text_fa: "بپزید", text_en: "Bake", image: "/img/barbari-classic.webp" },
  ],
};

const newerVariation = {
  ...sampleVariation,
  id: "var-2",
  slug: "sesame",
  name_fa: "کنجدی جدید",
  name_en: "New Sesame",
  steps: [{ text_fa: "پخت با کنجد", text_en: "Bake with sesame", image: "/img/barbari-sesame.webp" }],
};

const sampleRecipe = {
  id: "rec-1",
  slug: "barbari-bread",
  title_fa: "نان بربری",
  title_en: "Barbari Bread",
  description_fa: "نان تنوری سنتی",
  description_en: "Traditional hearth bread",
  story_fa: ["قصهٔ نان بربری سنتی با عطر کنجد و تنور سنگ داغ."],
  story_en: ["Traditional hearth flatbread story."],
  vertical: "bakery",
  category: "نان",
  difficulty: "medium" as const,
  prep_min: 20,
  cook_min: 15,
  rest_min: 30,
  servings: 4,
  image: "/img/barbari.webp",
  tags: [],
  variations: [sampleVariation, newerVariation],
};

vi.mock("@/data/client", () => ({
  useContent: () => ({
    formulaSalt: () => 2,
    getIngredient: (id: string) => ({ id, name_fa: id === "flour" ? "آرد نان" : "آب", name_en: id }),
    getVertical: () => ({ id: "bakery", color: "mustard", name_fa: "نانوایی", name_en: "Bakery" }),
    getVariation: () => ({ recipe: sampleRecipe, variation: newerVariation }),
  }),
  formulaHydration: () => 70,
  formulaTotalG: () => 900,
  itemGrams: (_formula: unknown, pct: number) => pct * 5,
  UI: {
    variation: {
      kicker: "RECIPE",
      family_label_fa: "مربوط به دستور",
      watch_video_fa: "تماشای ویدیو",
      print_fa: "چاپ",
      print_aria_fa: "چاپ این دستور",
      share_fa: "اشتراک‌گذاری",
      ferment_title_en: "FERMENTATION",
      guided_steps_fa: "مراحل راهنما",
      formula_title_fa: "مواد لازم و مقادیر",
      formula_sub_fa: "مواد لازم را آماده کنید و در صورت نیاز مقیاس دستور را تغییر دهید.",
      scale_note_fa: "مقادیر به‌صورت خودکار به‌روزرسانی می‌شوند و نسبت‌ها ثابت می‌ماند.",
      flour_note_fa: "ردیف‌های آرد = پایهٔ ۱۰۰٪",
      copy_formula_fa: "کپی مواد لازم",
      copy_formula_aria_fa: "کپی فهرست مواد لازم به‌صورت متن",
      calc_btn_fa: "محاسبهٔ اندازهٔ مواد",
      calc_aria_fa: "باز کردن این دستور در محاسبه‌گر خمیر",
      back_family_fa: "همهٔ نسخه‌های این دستور",
      method_title_fa: "مراحل پخت",
      method_sub_fa: "مراحل را قدم‌به‌گام دنبال کنید و هر مرحله را پس از انجام تیک بزنید.",
      step_label_fa: "مرحله",
      check_aria_fa: "علامت‌زدن این مرحله",
      prev_fa: "نسخهٔ قبلی",
      next_fa: "نسخهٔ بعدی",
    },
    family: {
      ferment_cold_fa: "تخمیر سرد",
      ferment_room_fa: "دمای محیط",
      spec_target_fa: "هدف",
      spec_hyd_fa: "هیدراتاسیون",
      spec_salt_fa: "نمک",
      spec_ferment_fa: "تخمیر",
      save_fa: "ذخیره",
      saved_fa: "ذخیره شد",
      save_aria_fa: "ذخیره دستور",
      source_label_fa: "منبع",
    },
    recipes: { title_fa: "دستورها" },
    favorites: { added_fa: "اضافه شد", removed_fa: "حذف شد" },
    log: { copy_failed_fa: "کپی ناموفق" },
  },
}));

import { VariationScreen } from "./variation-screen";

describe("VariationScreen hero gallery & sticky ingredients SSR contract", () => {
  it("replaces fermentation aside with hero Fibonacci photo gallery and keeps sticky ingredients from md up", () => {
    const html = renderToString(
      <VariationScreen slug="barbari-bread" variation="sesame" />,
    ).replace(/<!-- -->/g, "");

    expect(html).toContain('aria-label="پرش سریع در دستور"');
    expect(html).toContain('aria-label="گالری تصاویر نسخه‌های دستور"');
    expect(html).toContain("/img/barbari-classic.webp");
    expect(html).toContain("/img/barbari-sesame.webp");
    expect(html).toContain("جدیدترین");
    expect(html).toContain("قصهٔ نان بربری سنتی با عطر کنجد و تنور سنگ داغ.");
    expect(html).toContain("md:sticky md:top-[7.5rem] md:self-start");
    expect(html).toContain("md:min-h-[80vh]");
    expect(html).toContain('aria-controls="mobile-sticky-ingredients"');
    expect(html).toContain('id="ingredients"');
    expect(html).toContain('id="method"');
    expect(html).toContain('id="details"');
    expect(html).not.toContain("FERMENT.SYS");
    expect(html).not.toContain("تخمیر و جزئیات");
  });

  it("renders icon-only red cook-mode button in sticky bar and omits NONE fermentation badge", () => {
    const origFerment = newerVariation.fermentation;
    newerVariation.fermentation = { type: "none", time_h: 0, temp_c: 20 };
    try {
      const html = renderToString(
        <VariationScreen slug="barbari-bread" variation="sesame" />,
      ).replace(/<!-- -->/g, "");

      expect(html).not.toContain(">NONE<");
      expect(html).toMatch(/aria-label="پرش سریع در دستور".*bg-brand-deep.*<span class="sr-only">/);
    } finally {
      newerVariation.fermentation = origFerment;
    }
  });
});
