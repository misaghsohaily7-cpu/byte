/**
 * recipe-nutrition.test.tsx — UI5 public surface render contract (SSR).
 *
 * No jsdom: the card/badge are presentational, pinned via renderToString.
 * The requirement is SEO/print/no-JS — so what matters is that the NUMBERS
 * appear in the server-rendered markup, not that they can be clicked.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { KcalBadge, RecipeNutritionCard } from "./recipe-nutrition";
import type { RecipeCalorieSummary, RecipeNutrition } from "@/lib/recipe-nutrition";

const full: RecipeNutrition = {
  kcal: 250,
  proteinG: 15,
  carbsG: 30,
  fatG: 10,
  fiberG: 4,
  perServing: { kcal: 62.5, proteinG: 3.8, carbsG: 7.5, fatG: 2.5, fiberG: 1 },
  coverage: { covered: 5, total: 5 },
  macroCoverage: {
    kcal: { covered: 5, total: 5 }, proteinG: { covered: 5, total: 5 },
    carbsG: { covered: 5, total: 5 }, fatG: { covered: 5, total: 5 },
    fiberG: { covered: 5, total: 5 },
  },
  skipped: [],
};

const partial: RecipeNutrition = {
  ...full,
  kcal: 250,
  coverage: { covered: 3, total: 5 },
  skipped: ["mystery (no nutrition data)", "egg (piece)"],
};

describe("UI5 — RecipeNutritionCard (SSR)", () => {
  // React emits comment nodes around interpolated text (250<!-- --> kcal…);
  // strip them so plain-substring assertions see the rendered sentence
  const clean = (html: string) => html.replace(/<!--\s*-->/g, "");
  const render = (nutrition: RecipeNutrition) => clean(renderToString(<RecipeNutritionCard nutrition={nutrition} />));

  it("separates the whole-recipe calories from readable macro values", () => {
    const html = render(full);
    expect(html).toContain("Nutrition");
    expect(html).toContain("Whole recipe");
    expect(html).toContain("250");
    expect(html).toContain("Protein");
    expect(html).toContain("Carbohydrates");
    expect(html).toContain("Fat");
    expect(html).toContain("Fiber");
    expect(html).toContain("15");
    expect(html).toContain("30");
    expect(html).toContain("10");
  });

  it("renders the per-serving line when servings are known", () => {
    const html = render(full);
    expect(html).toContain("Per serving:");
    expect(html).toContain("62.5");
  });

  it("omits the per-serving line when perServing is null (G1)", () => {
    const html = render({ ...full, perServing: null });
    expect(html).not.toContain("/ serving");
  });

  it("discloses partial coverage in English", () => {
    const html = render(partial);
    expect(html).toContain("Based on 3/5 ingredients");
  });

  it("lists the excluded rows (honest skip disclosure)", () => {
    const html = render(partial);
    expect(html).toContain("mystery (no nutrition data)");
    expect(html).toContain("egg (piece)");
  });

  it("shows no partial note when coverage is complete", () => {
    const html = render(full);
    expect(html).not.toContain("Based on");
  });

  it("renders an unknown macro as a dash, never a zero", () => {
    const html = render({
      ...full,
      proteinG: null,
      perServing: { ...full.perServing!, proteinG: null },
      macroCoverage: { ...full.macroCoverage, proteinG: { covered: 2, total: 5 } },
    });
    expect(html).toContain("Protein");
    expect(html).toContain("—");
    expect(html).toContain("Incomplete macro data: protein 2/5");
  });

  it("D1 — zero coverage renders a neutral note (no zeros, no red)", () => {
    const html = render({
      ...full, kcal: 0, proteinG: null, carbsG: null, fatG: null, fiberG: null,
      perServing: null, coverage: { covered: 0, total: 4 }, skipped: [],
      macroCoverage: {
        kcal: { covered: 0, total: 4 }, proteinG: { covered: 0, total: 4 },
        carbsG: { covered: 0, total: 4 }, fatG: { covered: 0, total: 4 },
        fiberG: { covered: 0, total: 4 },
      },
    });
    expect(html).toContain("Nutrition information for this recipe is not yet available.");
    expect(html).not.toContain("0 kcal");
    expect(html).not.toContain("text-brand-deep"); // no red alarm
    expect(html).not.toContain("Based on");
  });

  it("renders Persian copy, units, digits and RTL without English macro labels", () => {
    const html = clean(renderToString(<RecipeNutritionCard nutrition={full} lang="fa" />));
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("اطلاعات تغذیه‌ای");
    expect(html).toContain("کل دستور");
    expect(html).toContain("۲۵۰");
    expect(html).toContain("پروتئین");
    expect(html).toContain("کربوهیدرات");
    expect(html).toContain("چربی");
    expect(html).toContain("هر سروینگ:");
    expect(html).toContain("۶۲٫۵");
    expect(html).not.toMatch(/kcal|protein|carbs|Nutrition/);
  });

  it("localizes incomplete data warnings without exposing technical ingredient identifiers", () => {
    const html = clean(renderToString(<RecipeNutritionCard nutrition={{
      ...partial, proteinG: null,
      macroCoverage: { ...partial.macroCoverage, proteinG: { covered: 2, total: 5 } },
    }} lang="fa" />));
    expect(html).toContain("بر اساس اطلاعات ۳ از ۵ ماده");
    expect(html).toContain("اطلاعات ناقص مواد مغذی: پروتئین ۲/۵");
    expect(html).toContain("تعداد موارد لحاظ‌نشده در محاسبه: ۲");
    expect(html).not.toContain("mystery");
    expect(html).toContain("پروتئین");
    expect(html).toContain("—");
  });
});

describe("UI5 — KcalBadge (SSR)", () => {
  const summary = (over: Partial<RecipeCalorieSummary> = {}): RecipeCalorieSummary => ({
    kcal: 250,
    perServingKcal: 62.5,
    partial: false,
    coverage: { covered: 5, total: 5 },
    timeMin: 30,
    ...over,
  });

  it("renders calories + time", () => {
    const html = renderToString(<KcalBadge summary={summary()} />);
    expect(html).toContain("250 kcal · 30m");
    expect(html).not.toContain("*");
  });

  it("marks partial coverage with an asterisk (+ title disclosure)", () => {
    const html = renderToString(
      <KcalBadge summary={summary({ partial: true, coverage: { covered: 3, total: 5 } })} />,
    );
    expect(html).toContain("250 kcal*");
    expect(html).toContain("partial: 3/5");
  });

  it("does not display zero calories when no ingredient calories are known", () => {
    const html = renderToString(<KcalBadge summary={summary({ partial: true, coverage: { covered: 0, total: 4 } })} />);
    expect(html).toContain("— kcal*");
    expect(html).not.toContain("0 kcal");
  });

  it("omits the time when it is zero", () => {
    const html = renderToString(<KcalBadge summary={summary({ timeMin: 0 })} />);
    expect(html).toContain("250 kcal");
    expect(html).not.toContain("m<");
  });
});
