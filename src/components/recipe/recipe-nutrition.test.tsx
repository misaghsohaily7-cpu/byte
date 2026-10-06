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

  it("renders the total macros + the bilingual heading", () => {
    const html = render(full);
    expect(html).toContain("NUTRITION ·");
    expect(html).toContain("تغذیه");
    expect(html).toContain("250 kcal · 15g protein · 30g carbs · 10g fat");
  });

  it("renders the per-serving line when servings are known", () => {
    const html = render(full);
    expect(html).toContain("62.5 kcal / serving");
  });

  it("omits the per-serving line when perServing is null (G1)", () => {
    const html = render({ ...full, perServing: null });
    expect(html).not.toContain("/ serving");
  });

  it("discloses partial coverage in both languages", () => {
    const html = render(partial);
    expect(html).toContain("Based on 3/5 ingredients");
    expect(html).toContain("بر اساس");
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

  it("D1 — zero coverage renders a neutral note (no zeros, no red)", () => {
    const html = render({ ...full, kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, perServing: null, coverage: { covered: 0, total: 4 }, skipped: [] });
    expect(html).toContain("اطلاعات تغذیه‌ای");
    expect(html).not.toContain("0 kcal");
    expect(html).not.toContain("text-brand-deep"); // no red alarm
    expect(html).not.toContain("Based on");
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

  it("omits the time when it is zero", () => {
    const html = renderToString(<KcalBadge summary={summary({ timeMin: 0 })} />);
    expect(html).toContain("250 kcal");
    expect(html).not.toContain("m<");
  });
});
