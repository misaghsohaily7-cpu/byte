/**
 * pastry-builder.test.tsx — R2b-2 render contract.
 *
 * Node env, NO jsdom: the surface renders through react-dom/server and the
 * claims that matter are textual — the pastry vocabulary is present, the
 * fermentation vocabulary is NOT, the ratio math is pinned, the shared flour
 * referee behaves. Interactions are the proven BreadBuilder flows.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PastryBuilder } from "./pastry-builder";
import { PASTRY_GROUPS } from "@/lib/admin/builder-formula";
import type { PickerIngredient } from "./bread-builder";

/* ── fixtures (a pound-cake-shaped pastry formula) ────────────── */
const flour: PickerIngredient = {
  id: "cake-flour", nameFa: "آرد کیک", nameEn: "Cake flour", type: "flour",
  waterFactor: 0, verticalIds: ["pastry"], defaultGroups: { pastry: "FLOURS" },
};
const sugar: PickerIngredient = {
  id: "sugar", nameFa: "شکر", nameEn: "Sugar", type: "additive",
  waterFactor: 0, verticalIds: ["bakery", "pastry"],
  defaultGroups: { bakery: "SWEETENERS", pastry: "SUGARS" },
};
const butter: PickerIngredient = {
  id: "butter", nameFa: "کره", nameEn: "Butter", type: "fat",
  waterFactor: 0.15, verticalIds: ["pastry"], defaultGroups: { pastry: "FATS" },
};
const egg: PickerIngredient = {
  id: "egg", nameFa: "تخم‌مرغ", nameEn: "Egg", type: "additive",
  waterFactor: 0.75, verticalIds: ["pastry"], defaultGroups: { pastry: "EGGS" },
};
const water: PickerIngredient = {
  id: "water", nameFa: "آب", nameEn: "Water", type: "water",
  waterFactor: 1, verticalIds: ["pastry"], defaultGroups: { pastry: "LIQUIDS" },
};

const row = (ing: PickerIngredient, pct: number) => ({
  ingredientId: ing.id,
  bakersPct: pct,
  isFlour: ing.type === "flour",
  isWater: ing.type === "water",
  unit: "g" as const,
  ingredient: ing,
});

function render(formula: unknown[]) {
  const variation = {
    id: "v1", slug: "pound", nameFa: "کیک پوند", nameEn: "Pound cake", source: "",
    targetPieces: 12, targetWeightPerPieceG: 85,
    fermentType: "room", fermentHours: 0, fermentTempC: 22,
    steps: [], published: false, isPro: false, statusFa: "draft", statusEn: "draft",
    proNotesFa: null, proNotesEn: null,
    prefermentType: null, prefermentFlourPct: null, prefermentHydrationPct: null,
    prefermentYeastPct: null, starterHydrationPct: null,
    topping: null,
    bakingProfile: { tempC: 180, timeMin: 25, note: "fan" },
    measureMode: "bakers", ratioLabel: null,
    formula, updatedAt: "",
  };
  return renderToString(
    <PastryBuilder
      recipeId="r1"
      verticalId="pastry"
      variations={[variation as never]}
      selectedId="v1"
      onSelect={() => {}}
      onPatch={() => {}}
      onVariationsChange={() => {}}
      registries={{
        verticals: [{ id: "pastry", nameFa: "شیرینی", nameEn: "PASTRY" }],
        tags: [],
        ingredients: [flour, sugar, butter, egg, water],
        recipesLight: [],
        articlesLight: [],
        productsLight: [],
      }}
    />,
  );
}

/* ── surface identity ─────────────────────────────────────────── */
describe("PastryBuilder render — identity", () => {
  it("PASTRY-branded header + PASTRY.FORMULA + mode badge", () => {
    const html = render([row(flour, 100), row(sugar, 85)]);
    expect(html).toContain("PASTRY.BUILDER");
    expect(html).toContain("PASTRY.FORMULA");
    expect(html).toContain("MODE: PASTRY FORMULA");
  });

  it("R2b-6 — the shared sandbox toggle lives in the header", () => {
    const html = render([row(flour, 100)]);
    expect(html).toContain("REGISTRY ⇄ SANDBOX");
    expect(html).toContain("رجیستری ⇄ سندباکس");
  });

  it("carries NO fermentation/bakery vocabulary (pastry is not bread)", () => {
    const html = render([row(flour, 100), row(sugar, 85)]);
    expect(html).not.toMatch(/HYDRATION/i);
    expect(html).not.toMatch(/FERMENT/i);
    expect(html).not.toMatch(/STARTER/i);
    expect(html).not.toMatch(/PREFERMENT/i);
    expect(html).not.toContain("BAKERY.FORMULA");
    // the bakery group name (LEAVENING) must not survive the vocabulary switch
    expect(html).not.toContain("LEAVENING");
  });

  it("all twelve group chips, bilingual (REG1a +NUTS_SEEDS)", () => {
    const html = render([row(flour, 100)]);
    for (const g of PASTRY_GROUPS) {
      expect(html).toContain(g.key);
      expect(html).toContain(g.fa);
    }
  });

  it("YIELD + OVEN header chips read the audited target/bake fields", () => {
    const html = render([row(flour, 100)]);
    expect(html).toContain("yield 12 × 85 g");
    expect(html).toContain("oven 180°C · 25 min");
  });
});

/* ── the pastry signature: RATIO READOUTS ─────────────────────── */
describe("PastryBuilder render — ratio readouts", () => {
  it("SUGAR:FLOUR · FAT:FLOUR · EGG:FLOUR from group sums", () => {
    const html = render([row(flour, 100), row(sugar, 85), row(butter, 60), row(egg, 50)]);
    expect(html).toContain("sugar:flour 0.85 : 1");
    expect(html).toContain("fat:flour 0.60 : 1");
    expect(html).toContain("egg:flour 0.50 : 1");
  });
  it("absent groups read — (egg-free formula)", () => {
    const html = render([row(flour, 100), row(sugar, 70), row(butter, 60)]);
    expect(html).toContain("egg:flour —");
    expect(html).toContain("sugar:flour 0.70 : 1");
  });
  it("no flour at all → every ratio reads —", () => {
    const html = render([row(sugar, 70)]);
    expect(html).toContain("sugar:flour —");
  });
});

/* ── the shared flour referee, inherited ──────────────────────── */
describe("PastryBuilder render — flour lock + Σ verdict", () => {
  it("lone flour is LOCKED: stored 55 renders as the disabled 100 base", () => {
    const html = render([row(flour, 55), row(sugar, 85)]);
    expect(html).toContain("disabled");
    expect(html).toMatch(/value="100"/);
  });
  it("Σ verdict GREEN when the lone flour resolves to 100", () => {
    const html = render([row(flour, 100), row(sugar, 85)]);
    expect(html).toContain("Σ FLOUR = 100 ✓");
  });
  it("Σ verdict RED on an unbalanced 60+30 blend (blends stay editable)", () => {
    const rye: PickerIngredient = {
      ...flour, id: "rye-flour", nameEn: "Rye flour", defaultGroups: { pastry: "FLOURS" },
    };
    const html = render([row(flour, 60), row(rye, 30), row(sugar, 85)]);
    expect(html).toContain("≠ 100");
    expect(html).toContain("FIX THE BLEND");
  });
});

/* ── empty state ──────────────────────────────────────────────── */
describe("PastryBuilder render — empty state", () => {
  it("CRUMB art + bilingual empty line when no rows", () => {
    const html = render([]);
    expect(html).toContain("هنوز ردیفی اضافه نشده");
    expect(html).toContain("No rows added yet");
    expect(html).toContain("CRUMB");
  });
  it("registry rows carry the [reg✓] badge", () => {
    const html = render([row(flour, 100)]);
    expect(html).toContain("reg✓");
  });
});
