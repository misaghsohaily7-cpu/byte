/**
 * cooking-builder.test.tsx — R2b-3 render contract.
 *
 * Node env, NO jsdom: the surface renders through react-dom/server. What
 * matters textually: the kitchen vocabulary is present, the DOUGH vocabulary
 * (BAKER / Σ FLOUR / HYDRATION / FERMENT / STARTER / PREFERMENT / PASTRY)
 * is absent from the rendered surface, and the Σ-WEIGHT / PER-SERVING math
 * is the pure kitchenSummary contract shown live.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CookingBuilder } from "./cooking-builder";
import { COOKING_GROUPS } from "@/lib/admin/builder-formula";
import type { PickerIngredient } from "./bread-builder";

/* ── fixtures (a kuku-shaped pot: 600g protein + 300ml liquid → Σ 900) ── */
const chicken: PickerIngredient = {
  id: "chicken", nameFa: "مرغ", nameEn: "Chicken", type: "additive",
  waterFactor: 0.65, verticalIds: ["cooking"],
  defaultGroups: { cooking: "PROTEIN" },
};
const water: PickerIngredient = {
  id: "water", nameFa: "آب", nameEn: "Water", type: "water",
  waterFactor: 1, verticalIds: ["cooking"],
  defaultGroups: { cooking: "LIQUID" }, densityGperMl: 1,
};
const oil: PickerIngredient = {
  id: "olive-oil", nameFa: "روغن زیتون", nameEn: "Olive oil", type: "fat",
  waterFactor: 0, verticalIds: ["cooking"],
  defaultGroups: { cooking: "FAT" }, densityGperMl: 0.92,
};
const salt: PickerIngredient = {
  id: "sea-salt", nameFa: "نمک", nameEn: "Sea salt", type: "salt",
  waterFactor: 0, verticalIds: ["cooking"],
  defaultGroups: { cooking: "SEASONING" },
};

const row = (ing: PickerIngredient, amount: number, unit = "g") => ({
  ingredientId: ing.id,
  bakersPct: amount, // standard mode: the AMOUNT lives in this column
  isFlour: false,
  isWater: ing.type === "water",
  unit,
  ingredient: ing,
});

function render(formula: unknown[], servings = 4) {
  const variation = {
    id: "v1", slug: "classic", nameFa: "کوکو مرغ", nameEn: "Chicken kuku", source: "",
    targetPieces: 1, targetWeightPerPieceG: 500,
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
    <CookingBuilder
      recipeId="r1"
      verticalId="cooking"
      servings={servings}
      prepMin={15}
      cookMin={30}
      variations={[variation as never]}
      selectedId="v1"
      onSelect={() => {}}
      onPatch={() => {}}
      onVariationsChange={() => {}}
      registries={{
        verticals: [{ id: "cooking", nameFa: "آشپزی", nameEn: "COOKING" }],
        tags: [],
        ingredients: [chicken, water, oil, salt],
        recipesLight: [],
        articlesLight: [],
        productsLight: [],
      }}
    />,
  );
}

/* ── surface identity ─────────────────────────────────────────── */
describe("CookingBuilder render — identity", () => {
  it("COOKING-branded header + KITCHEN.FORMULA + MODE: STANDARD", () => {
    const html = render([row(chicken, 600), row(water, 300, "ml")]);
    expect(html).toContain("COOKING.BUILDER");
    expect(html).toContain("آشپزی");
    expect(html).toContain("KITCHEN.FORMULA");
    expect(html).toContain("MODE: STANDARD");
  });

  it("R2b-6 — the shared sandbox toggle lives in the header", () => {
    const html = render([row(chicken, 600)]);
    expect(html).toContain("REGISTRY ⇄ SANDBOX");
    expect(html).toContain("رجیستری ⇄ سندباکس");
  });

  it("cooking has NO dough math — forbidden vocabulary is absent", () => {
    const html = render([row(chicken, 600), row(water, 300, "ml")]);
    expect(html).not.toMatch(/BAKER/i);
    expect(html).not.toContain("Σ FLOUR");
    expect(html).not.toMatch(/HYDRATION/i);
    expect(html).not.toMatch(/FERMENT/i);
    expect(html).not.toMatch(/STARTER/i);
    expect(html).not.toMatch(/PREFERMENT/i);
    expect(html).not.toMatch(/PASTRY/i);
    expect(html).not.toContain("BAKERY.FORMULA");
    expect(html).not.toContain("PASTRY.FORMULA");
  });

  it("family chips render: servings · prep/cook · total weight · per serving", () => {
    const html = render([row(chicken, 600), row(water, 300, "ml")]);
    expect(html).toContain("servings 4");
    expect(html).toContain("prep 15m · cook 30m");
    // 600 g + 300 ml @ density 1 → Σ 900 g (the registry conversion)
    expect(html).toContain("total weight 900 g");
    expect(html).toContain("per serving 225 g");
  });

  it("all ten kitchen chips, bilingual", () => {
    const html = render([row(chicken, 600)]);
    for (const g of COOKING_GROUPS) {
      expect(html).toContain(g.key);
      expect(html).toContain(g.fa);
    }
  });
});

/* ── amount + unit columns ────────────────────────────────────── */
describe("CookingBuilder render — AMOUNT/UNIT rows", () => {
  it("amount is a plain value (no % suffix), unit select is labelled per row", () => {
    const html = render([row(chicken, 600), row(oil, 30, "ml")]);
    expect(html).toContain('value="600"');
    expect(html).toContain("unit for Chicken");
    expect(html).toContain("unit for Olive oil");
    expect(html).toContain("amount for Chicken");
    // the kitchen table has NO baker's-% column
    expect(html).not.toMatch(/BAKER/i);
  });

  it("count-only rows are EXCLUDED from Σ and disclosed", () => {
    // baseline: 450 g + 2 g salt = Σ 452, nothing excluded
    const html = render([row(chicken, 450), row(salt, 2)]);
    expect(html).toContain("total weight 452 g");
    expect(html).not.toContain("count-only");
    // add a 3-piece row: Σ stays 452 g, the piece is disclosed, never grammed
    const withPieces = render([
      row(chicken, 450),
      row(salt, 2),
      row({ ...chicken, id: "egg", nameEn: "Egg" }, 3, "piece"),
    ]);
    expect(withPieces).toContain("total weight 452 g");
    expect(withPieces).toContain("count-only");
    expect(withPieces).toContain("+1");
  });

  it("servings 0 → per serving renders —, never NaN", () => {
    const html = render([row(chicken, 600), row(water, 300, "ml")], 0);
    expect(html).toContain("per serving —");
    expect(html).toContain("servings —");
    expect(html).not.toMatch(/NaN|∞/);
  });

  it("R2b-6 — a SANDBOX row counts in Σ-weight exactly like a registry row", () => {
    // sandbox = uncurated (no world); the kitchen math iterates every row
    const ghost: PickerIngredient = {
      id: "ghost-sauce", nameFa: "سس ناشناخته", nameEn: "Ghost sauce", type: "additive",
      waterFactor: 0, verticalIds: [], defaultGroups: { cooking: "SAUCE" },
    };
    const html = render([row(chicken, 450), row(ghost, 50)]);
    expect(html).toContain("needs mapping");
    expect(html).toContain("نیاز به نگاشت");
    expect(html).toContain("total weight 500 g");
  });
});

/* ── shared furniture ─────────────────────────────────────────── */
describe("CookingBuilder render — shared furniture", () => {
  it("CRUMB empty state, bilingual", () => {
    const html = render([]);
    expect(html).toContain("هنوز ردیفی اضافه نشده");
    expect(html).toContain("No rows added yet");
    expect(html).toContain("CRUMB");
  });
  it("registry rows carry the [reg✓] badge", () => {
    const html = render([row(chicken, 600)]);
    expect(html).toContain("reg✓");
  });
});
