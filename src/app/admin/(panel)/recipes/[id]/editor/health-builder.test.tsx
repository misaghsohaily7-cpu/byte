/**
 * health-builder.test.tsx — R2b-4 render contract.
 *
 * Node env, NO jsdom: the surface renders through react-dom/server. The
 * claims that matter: the clinical vocabulary is present, the DOUGH and
 * kitchen/bar vocabulary is NOT, the macro math is the pure rowMacros/
 * nutritionSummary contract shown live, unknown nutrition stays "—" with
 * the ONT3 pending disclosure (never NaN, never a 0-lie), and the
 * dietary-conflict referee renders its bilingual warning WITHOUT blocking
 * the save.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HealthBuilder } from "./health-builder";
import { HEALTH_GROUPS } from "@/lib/admin/builder-formula";
import type { PickerIngredient, RegistryBundle } from "./bread-builder";

/* ── fixtures: a clinical protocol with real per-100g facts ───── */
const flour: PickerIngredient = {
  id: "bread-flour", nameFa: "آرد گندم", nameEn: "Wheat flour", type: "flour",
  waterFactor: 0, verticalIds: ["health"],
  defaultGroups: { health: "GRAINS" },
  caloriesPer100g: 364, proteinPer100g: 10, carbsPer100g: 76, fatPer100g: 1,
  tagSlugs: ["gluten"],
  /* server-classified EU-14 subset — what getAdminRecipe rides on rows */
  allergenTagSlugs: ["gluten"],
};
const chicken: PickerIngredient = {
  id: "chicken", nameFa: "مرغ", nameEn: "Chicken", type: "additive",
  waterFactor: 0.65, verticalIds: ["health"],
  defaultGroups: { health: "PROTEIN" },
  caloriesPer100g: 200, proteinPer100g: 30, carbsPer100g: 0, fatPer100g: 8,
  tagSlugs: [],
};
/* ONT3-pending: zero nutrition facts curated yet */
const mystery: PickerIngredient = {
  id: "mystery-herb", nameFa: "گیاه ناشناخته", nameEn: "Mystery herb", type: "additive",
  waterFactor: 0, verticalIds: ["health"],
  defaultGroups: { health: "PRODUCE" },
  tagSlugs: [],
};

const TAGS: RegistryBundle["tags"] = [
  { id: "t-gluten", slug: "gluten", nameFa: "گلوتن", nameEn: "Gluten", group: "allergen" },
  { id: "t-egg", slug: "egg", nameFa: "تخم‌مرغ", nameEn: "Egg", group: "allergen" },
  { id: "t-gf", slug: "gluten-free", nameFa: "بدون گلوتن", nameEn: "Gluten-Free", group: "dietary" },
  { id: "t-vegan", slug: "vegan", nameFa: "وگان", nameEn: "Vegan", group: "dietary" },
];

const row = (ing: PickerIngredient, amount: number, unit = "g") => ({
  ingredientId: ing.id,
  bakersPct: amount, // standard mode: the AMOUNT lives in this column
  isFlour: false,
  isWater: false,
  unit,
  ingredient: ing,
});

function render(formula: unknown[], opts: { servings?: number; tags?: string[] } = {}) {
  const variation = {
    id: "v1", slug: "renal-trial", nameFa: "پروتکل کلیوی", nameEn: "Renal trial", source: "",
    targetPieces: 1, targetWeightPerPieceG: 0,
    fermentType: "room", fermentHours: 0, fermentTempC: 22,
    steps: [], published: false, isPro: false, statusFa: "draft", statusEn: "draft",
    proNotesFa: null, proNotesEn: null,
    prefermentType: null, prefermentFlourPct: null, prefermentHydrationPct: null,
    prefermentYeastPct: null, starterHydrationPct: null,
    topping: null, bakingProfile: null,
    measureMode: "standard", ratioLabel: null,
    formula, updatedAt: "",
  };
  return renderToString(
    <HealthBuilder
      recipeId="r1"
      verticalId="health"
      servings={opts.servings ?? 4}
      recipeTagSlugs={opts.tags ?? []}
      variations={[variation as never]}
      selectedId="v1"
      onSelect={() => {}}
      onPatch={() => {}}
      onVariationsChange={() => {}}
      registries={{
        verticals: [{ id: "health", nameFa: "سلامت", nameEn: "HEALTH" }],
        tags: TAGS,
        ingredients: [flour, chicken, mystery],
        recipesLight: [],
        articlesLight: [],
        productsLight: [],
      }}
    />,
  );
}

/* ── surface identity ─────────────────────────────────────────── */
describe("HealthBuilder render — identity", () => {
  it("HEALTH-branded header + CLINICAL.FORMULA + MODE: CLINICAL", () => {
    const html = render([row(chicken, 200), row(flour, 100)]);
    expect(html).toContain("HEALTH.BUILDER");
    expect(html).toContain("سلامت بالینی");
    expect(html).toContain("CLINICAL.FORMULA");
    expect(html).toContain("MODE: CLINICAL");
  });

  it("R2b-6 — the shared sandbox toggle lives in the header", () => {
    const html = render([row(chicken, 200)]);
    expect(html).toContain("REGISTRY ⇄ SANDBOX");
    expect(html).toContain("رجیستری ⇄ سندباکس");
  });

  it("the R2b-HF contract — forbidden vocabularies are absent", () => {
    const html = render([row(chicken, 200), row(flour, 100)], { tags: ["gluten-free"] });
    expect(html).not.toMatch(/BAKER/i);
    expect(html).not.toMatch(/HYDRATION/i);
    expect(html).not.toMatch(/FERMENT/i);
    expect(html).not.toMatch(/STARTER/i);
    expect(html).not.toMatch(/PREFERMENT/i);
    expect(html).not.toContain("Σ FLOUR");
    expect(html).not.toContain("PASTRY.FORMULA");
    expect(html).not.toContain("KITCHEN.FORMULA");
    expect(html).not.toContain("BREW");
    expect(html).not.toContain("SERVE PARAMS");
  });

  it("all nine clinical chips, bilingual (REG1a +DISTILLATES)", () => {
    const html = render([row(chicken, 200)]);
    for (const g of HEALTH_GROUPS) {
      expect(html).toContain(g.key);
      expect(html).toContain(g.fa);
    }
  });
});

/* ── macro math, pinned ───────────────────────────────────────── */
describe("HealthBuilder render — macro math", () => {
  it("200 g @200/100 + 100 g @364/100 → Σ 764 kcal; ÷4 servings → 191", () => {
    const html = render([row(chicken, 200), row(flour, 100)]);
    expect(html).toContain("Σ kcal 764");
    expect(html).toContain("kcal / serving");
    expect(html).toContain("191");
    // per-100g facts ride the rows
    expect(html).toContain("364");
    expect(html).toContain("200");
  });

  it("ONT3-pending row: cells render —, disclosure shows, never NaN/0-lie", () => {
    const html = render([row(chicken, 200), row(mystery, 5)]);
    expect(html).toContain("nutrition pending · ONT3");
    expect(html).toContain("1/2 rows have per-100g facts");
    expect(html).not.toMatch(/NaN/);
    // the covered row's total stands: 400 kcal — the pending one adds nothing
    expect(html).toContain("Σ kcal 400");
  });

  it("R2b-6 — a SANDBOX row with facts contributes to Σ kcal, never silently dropped", () => {
    // sandbox = uncurated (no world) — it still participates in the summary
    const sandboxOil: PickerIngredient = {
      id: "sandbox-oil", nameFa: "روغن سندباکس", nameEn: "Sandbox oil", type: "fat",
      waterFactor: 0, verticalIds: [],
      defaultGroups: { health: "FATS" },
      caloriesPer100g: 100, proteinPer100g: 0, carbsPer100g: 0, fatPer100g: 10,
      tagSlugs: [],
    };
    const html = render([row(chicken, 200), row(sandboxOil, 100)]);
    expect(html).toContain("needs mapping");
    expect(html).toContain("نیاز به نگاشت");
    // 200 g @200 = 400 + 100 g @100 = 100 → Σ 500 (÷4 → 125)
    expect(html).toContain("Σ kcal 500");
    expect(html).toContain("125");
  });

  it("live truth today: NOTHING curated → Σ reads —, not 0", () => {
    const html = render([row(mystery, 5)]);
    expect(html).toContain("Σ kcal —");
    expect(html).toContain("nutrition pending · ONT3");
  });
});

/* ── allergen alerts + dietary conflicts ──────────────────────── */
describe("HealthBuilder render — compliance panels", () => {
  it("EU-14 allergen chip from the ingredient tag + header count", () => {
    const html = render([row(flour, 100)]);
    expect(html).toContain("allergen alerts 1");
    expect(html).toContain("Gluten");
    expect(html).toContain("گلوتن");
    expect(html).toContain("EU-14");
  });

  it("client-added row (no server classification) falls back to the registries", () => {
    // a row whose ingredient carries only raw tagSlugs — like one picked
    // after hydration, before the next save round-trip
    const eggOnly: PickerIngredient = {
      ...chicken, id: "egg", nameEn: "Egg", nameFa: "تخم‌مرغ",
      tagSlugs: ["egg"], allergenTagSlugs: undefined,
    };
    const html = render([row(flour, 100), row(eggOnly, 50)]);
    expect(html).toContain("allergen alerts 2");
    expect(html).toContain("Egg");
  });

  it("gluten-free tag vs gluten ingredient → bilingual conflict row", () => {
    const html = render([row(flour, 100), row(chicken, 200)], { tags: ["gluten-free"] });
    expect(html).toContain("dietary conflicts 1");
    expect(html).toContain("conflict: gluten-free tag vs gluten ingredient");
    expect(html).toContain("تضاد: برچسب بدون گلوتن ولی ماده دارای گلوتن");
    expect(html).toContain("warning only");
    // WARN, NEVER BLOCK — the save button is still there and enabled-looking
    expect(html).toContain("Save rows (2)");
  });

  it("clean dietary plate → leafy status, no conflict rows", () => {
    const html = render([row(chicken, 200)], { tags: ["vegan"] });
    expect(html).toContain("dietary conflicts 0");
    expect(html).toContain("clean");
    expect(html).not.toContain("conflict:");
  });

  it("unknown recipe refs only dietary-known slugs constrain (pruned)", () => {
    const html = render([row(chicken, 200)], { tags: ["not-a-real-tag"] });
    expect(html).toContain("no dietary tags on this recipe");
  });
});

/* ── shared furniture ─────────────────────────────────────────── */
describe("HealthBuilder render — shared furniture", () => {
  it("CRUMB empty state, bilingual", () => {
    const html = render([]);
    expect(html).toContain("هنوز ردیفی اضافه نشده");
    expect(html).toContain("No rows added yet");
    expect(html).toContain("CRUMB");
  });
  it("registry rows carry the [reg✓] badge", () => {
    const html = render([row(chicken, 200)]);
    expect(html).toContain("reg✓");
  });
});
