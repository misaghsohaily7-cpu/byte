/**
 * cook-prep.test.tsx (CM1) — SSR: the mode-aware scaler control per measure
 * mode, the live checklist, and the no-formula neutral state.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/data/client", () => ({
  useContent: () => ({ getIngredient: (id: string) => ({ id, name_fa: "آرد", name_en: "Flour" }) }),
}));

import { effectiveStepTiming, PrepPanel } from "./cook-screen";
import type { ScaledRow } from "@/lib/cook/scaler";

const clean = (h: string) => h.replace(/<!-- -->/g, "");
const noop = () => {};
const setTarget = () => {};
const rows: ScaledRow[] = [
  { ingredient: "bread-flour", amount: 100, scaled: 500, displayUnit: "g" },
  { ingredient: "water", amount: 65, scaled: 325, displayUnit: "g" },
];
const guideVariation = {
  id: "v1", slug: "classic", name_fa: "اصلی", name_en: "Classic", source: "",
  formula: { target: { pieces: 1, weight_per_piece_g: 500 }, items: [] },
  fermentation: { time_h: 12, temp_c: 8, type: "cold" },
  steps: [], measure_mode: "standard" as const,
};
const guideRecipe = {
  slug: "drink", title_fa: "نوشیدنی", title_en: "Drink", vertical: "drinks", category: "", difficulty: "easy" as const,
  prep_min: 0, cook_min: 0, description_fa: "", description_en: "", story_fa: [], story_en: [], image: "", tags: [],
  variations: [guideVariation], related_recipe_ids: [], related_article_ids: [], related_product_ids: [], servings: 4,
};

const render = (props: Partial<React.ComponentProps<typeof PrepPanel>>) =>
  clean(
    renderToString(
      <PrepPanel
        isFa={false}
        mode="standard"
        hasRows
        target={{ servings: 4 }}
        setTarget={setTarget}
        scaled={rows}
        checked={new Set()}
        onToggle={noop}
        onStart={noop}
        {...props}
      />,
    ),
  );

describe("CM1 — prep scaler is mode-aware", () => {
  it("9a. bakers → pieces + weight-per-piece controls", () => {
    const html = render({ mode: "bakers", target: { pieces: 2, weightPerPieceG: 500 } });
    expect(html).toContain('aria-label="Increase pieces"');
    expect(html).toContain('aria-label="Increase weight"');
  });

  it("9b. standard → servings stepper", () => {
    const html = render({ mode: "standard", target: { servings: 4 } });
    expect(html).toContain('aria-label="Increase servings"');
  });

  it("9c. ratio → cups stepper", () => {
    const html = render({ mode: "ratio", target: { cups: 1 } });
    expect(html).toContain('aria-label="Increase cups"');
  });

  it("4. no formula → scaler hidden, neutral note, names-only checklist", () => {
    const html = render({ hasRows: false, scaled: [] });
    expect(html).not.toContain('aria-label="Increase servings"');
    expect(html).toContain("no numeric formula");
    expect(html).toContain("No ingredients are available");
  });

  it("checklist shows the scaled amount + unit live", () => {
    const html = render({});
    expect(html).toContain("500");
    expect(html).toContain("g");
    expect(html).toContain("Flour");
  });

  it("does not allow starting an empty recipe", () => {
    const html = render({ stepsAvailable: false });
    expect(html).toContain("disabled");
    expect(html).toContain("This guide has no steps yet.");
  });

  it("shows oven data and mode choices in Bake mode", () => {
    const html = render({
      recipe: guideRecipe,
      variation: { ...guideVariation, baking_profile: { tempC: 220, timeMin: 35, note: "Fan off" } },
      guidedMode: "bake",
      availableModes: ["cook", "bake"],
    });
    expect(html).toContain("BAKE PROFILE");
    expect(html).toContain("220°C");
    expect(html).toContain("Fan off");
    expect(html).toContain("Start baking");
    expect(html).toContain('aria-pressed="true"');
  });

  it("shows Brew parameters and scaled pour totals without inventing values", () => {
    const recipe = { ...guideRecipe, brew_params: { temp_c: 93, grind_en: "medium", ratio_label: "1:16" } };
    const variation = {
      ...guideVariation,
      measure_mode: "ratio" as const,
      ratio_label: "1:16",
      formula: { target: { pieces: 1, weight_per_piece_g: 500 }, items: [] },
      steps: [{ text_fa: "بلوم", text_en: "Bloom", mode_stage: "bloom" as const, duration_seconds: 35, water_add_g: 45 }],
    };
    const html = render({ recipe, variation, guidedMode: "brew", availableModes: ["cook", "brew"] });
    expect(html).toContain("BREW PARAMETERS");
    expect(html).toContain("1:16");
    expect(html).toContain("medium");
    expect(html).toContain("45 g");
    expect(html).toContain("Start brewing");
  });

  it("shows Mix glass, ice and serving temperature", () => {
    const recipe = { ...guideRecipe, serve_params: { glass_en: "Highball", ice: true as const, serve_temp: "cold" as const } };
    const html = render({ recipe, variation: guideVariation, guidedMode: "mix", availableModes: ["cook", "mix"] });
    expect(html).toContain("SERVING DETAILS");
    expect(html).toContain("Highball");
    expect(html).toContain("Ice");
    expect(html).toContain("Cold");
    expect(html).toContain("Start mixing");
  });

  it("renders sibling variation selector and prep/cook duration pills in PrepPanel", () => {
    const secondVariation = { ...guideVariation, id: "v2", slug: "iced", name_fa: "سرد", name_en: "Iced" };
    const recipe = { ...guideRecipe, prep_min: 10, cook_min: 15, variations: [guideVariation, secondVariation] };
    const html = render({ recipe, variation: guideVariation, guidedMode: "cook" });
    expect(html).toContain("VARIATIONS");
    expect(html).toContain("Iced");
    expect(html).toContain('aria-current="page"');
    expect(html).toContain("Prep:");
    expect(html).toContain("Cook:");
  });

  it("effectiveStepTiming prefers explicit timer_min/duration_seconds and falls back to text inference", () => {
    expect(effectiveStepTiming({ text_fa: "", text_en: "Simmer 12 minutes", duration_seconds: 90 })).toEqual({
      seconds: 90,
      inferred: false,
    });
    expect(effectiveStepTiming({ text_fa: "۵ دقیقه تفت دهید", text_en: "" })).toEqual({
      seconds: 300,
      inferred: true,
    });
    expect(effectiveStepTiming({ text_fa: "مواد را مخلوط کنید", text_en: "Mix gently" })).toEqual({
      inferred: false,
    });
  });
});
