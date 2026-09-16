/**
 * coffee-builder.test.tsx — R2b-5 render contract.
 *
 * Node env, NO jsdom: the surface renders through react-dom/server. The
 * claims that matter: the BARISTA vocabulary is present, the dough/kitchen/
 * clinical vocabularies are NOT, the shared ratio contract (parts × scale)
 * is shown live with per-row share %, the BREW readout comes from the
 * family brewParamsJson, and the zero-proof promise holds — no spirit
 * vocabulary anywhere on the surface.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CoffeeBuilder } from "./coffee-builder";
import { COFFEE_GROUPS } from "@/lib/admin/builder-formula";
import type { PickerIngredient, RegistryBundle } from "./bread-builder";

/* ── fixtures: an espresso cup on a 90 g/part scale ────────────── */
const beans: PickerIngredient = {
  id: "coffee-beans", nameFa: "دانه قهوه", nameEn: "Coffee beans", type: "additive",
  waterFactor: 0, verticalIds: ["coffee"],
  defaultGroups: { coffee: "BEANS" },
};
const water: PickerIngredient = {
  id: "water", nameFa: "آب", nameEn: "Water", type: "water",
  waterFactor: 1, verticalIds: ["coffee"],
  defaultGroups: { coffee: "WATER" },
};
const syrup: PickerIngredient = {
  id: "vanilla-syrup", nameFa: "شربت وانیل", nameEn: "Vanilla syrup", type: "additive",
  waterFactor: 0, verticalIds: ["coffee"],
  defaultGroups: { coffee: "SYRUPS" },
};

const BREW = {
  temp_c: 93,
  time_min: 4,
  grind_en: "medium-fine",
  grind_fa: "متوسط ریز",
  ratio_label: "1 : 2",
};

function render(formula: unknown[], opts: { target?: number; brew?: unknown } = {}) {
  const variation = {
    id: "v1", slug: "espresso", nameFa: "اسپرسو", nameEn: "Espresso", source: "",
    targetPieces: 1, targetWeightPerPieceG: opts.target ?? 90,
    fermentType: "room", fermentHours: 0, fermentTempC: 22,
    steps: [], published: false, isPro: false, statusFa: "draft", statusEn: "draft",
    proNotesFa: null, proNotesEn: null,
    prefermentType: null, prefermentFlourPct: null, prefermentHydrationPct: null,
    prefermentYeastPct: null, starterHydrationPct: null,
    topping: null, bakingProfile: null,
    measureMode: "ratio", ratioLabel: "1 : 2",
    formula, updatedAt: "",
  };
  return renderToString(
    <CoffeeBuilder
      recipeId="r1"
      verticalId="coffee"
      brewParams={opts.brew ?? BREW}
      variations={[variation as never]}
      selectedId="v1"
      onSelect={() => {}}
      onPatch={() => {}}
      onVariationsChange={() => {}}
      registries={{
        verticals: [{ id: "coffee", nameFa: "قهوه", nameEn: "COFFEE" }],
        tags: [],
        ingredients: [beans, water, syrup],
        recipesLight: [],
        articlesLight: [],
        productsLight: [],
      }}
    />,
  );
}

const partRow = (ing: PickerIngredient, parts: number) => ({
  ingredientId: ing.id,
  bakersPct: parts, // ratio mode: PARTS live in this column
  isFlour: false,
  isWater: ing.type === "water",
  unit: "part",
  ingredient: ing,
});
const cup = () => [partRow(beans, 1), partRow(water, 2), partRow(syrup, 0.5)];

/* ── surface identity ─────────────────────────────────────────── */
describe("CoffeeBuilder render — identity", () => {
  it("COFFEE-branded header + BARISTA.FORMULA + MODE: RATIO", () => {
    const html = render(cup());
    expect(html).toContain("COFFEE.BUILDER");
    expect(html).toContain("قهوه");
    expect(html).toContain("BARISTA.FORMULA");
    expect(html).toContain("MODE: RATIO");
  });

  it("R2b-6 — the shared sandbox toggle lives in the header", () => {
    const html = render(cup());
    expect(html).toContain("REGISTRY ⇄ SANDBOX");
    expect(html).toContain("رجیستری ⇄ سندباکس");
  });

  it("the R2b-5 contract — forbidden vocabularies are absent", () => {
    const html = render(cup());
    expect(html).not.toMatch(/BAKER/i);
    expect(html).not.toMatch(/HYDRATION/i);
    expect(html).not.toMatch(/FERMENT/i);
    expect(html).not.toContain("Σ FLOUR");
    expect(html).not.toContain("PASTRY.FORMULA");
    expect(html).not.toContain("KITCHEN.FORMULA");
    expect(html).not.toContain("CLINICAL.FORMULA");
    // zero-proof: no spirit metadata anywhere on the surface
    expect(html).not.toMatch(/ALCOHOL|ABV/i);
  });

  it("all eight barista chips, bilingual", () => {
    const html = render(cup());
    for (const g of COFFEE_GROUPS) {
      expect(html).toContain(g.key);
      expect(html).toContain(g.fa);
    }
  });
});

/* ── ratio math, pinned live ──────────────────────────────────── */
describe("CoffeeBuilder render — the shared ratio core", () => {
  it("1 + 2 + 0.5 parts → parts 3.5 · scale 90 g/part · grams 315", () => {
    const html = render(cup());
    expect(html).toContain("parts 3.5");
    expect(html).toContain("scale 90 g/part");
    expect(html).toContain("grams 315");
  });
  it("per-row grams: 90 / 180 / 45 in the = GRAMS column", () => {
    const html = render(cup());
    expect(html).toContain(">90<");
    expect(html).toContain(">180<");
    expect(html).toContain(">45<");
  });
  it("share % per ingredient (28.6 / 57.1 / 14.3)", () => {
    const html = render(cup());
    expect(html).toContain("Coffee beans 28.6%");
    expect(html).toContain("Water 57.1%");
    expect(html).toContain("Vanilla syrup 14.3%");
  });
  it("an empty cup reads 0/0 with no NaN, no fake share", () => {
    const html = render([]);
    expect(html).toContain("parts 0");
    expect(html).toContain("grams 0");
    expect(html).toContain("No rows added yet");
  });
  it("scale falls back to 100 g/part when the variation target is unset", () => {
    const html = render(cup(), { target: 0 });
    expect(html).toContain("scale 100 g/part");
    // parts are untouched by the fallback
    expect(html).toContain("parts 3.5");
  });
});

/* ── BREW readout (family field, parsed defensively) ──────────── */
describe("CoffeeBuilder render — BREW readout", () => {
  it("grind · temp · time from brewParamsJson", () => {
    const html = render(cup());
    expect(html).toContain("brew medium-fine · 93°C · 4m");
  });
  it("missing brew facts read —, never invented", () => {
    // false is not nullish, so it reaches the component as "no payload"
    const html = render(cup(), { brew: false });
    expect(html).toContain("brew —");
  });
  it("malformed brew payload is swallowed safely (still —)", () => {
    const html = render(cup(), { brew: "nope" });
    expect(html).toContain("brew —");
  });
});

/* ── save + provenance ────────────────────────────────────────── */
describe("CoffeeBuilder render — save + provenance", () => {
  it("the save bar names the row count and the locked parts unit", () => {
    const html = render(cup());
    expect(html).toContain("Save rows (3)");
    expect(html).toContain("parts unit is locked (ratio mode)");
  });
  it("registry rows are marked; R2b-6 sandbox rows carry the needs-mapping badge AND their share", () => {
    // R2b-6: sandbox = the ingredient belongs to no world (uncurated) —
    // it still participates in the ratio summary exactly like a registry row
    const html = render([
      partRow(beans, 1),
      {
        ingredientId: "mystery-bean",
        bakersPct: 1,
        isFlour: false,
        isWater: false,
        unit: "part",
        ingredient: {
          id: "mystery-bean", nameFa: "نامشخص", nameEn: "Mystery bean", type: "additive",
          waterFactor: 0, verticalIds: [], defaultGroups: {},
        },
      },
    ]);
    expect(html).toContain("reg✓");
    expect(html).toContain("needs mapping");
    expect(html).toContain("نیاز به نگاشت");
    // the sandbox row's share is computed, not dropped
    expect(html).toContain("Mystery bean 50.0%");
  });
  it("the CRUMB empty state is bilingual", () => {
    const html = render([]);
    expect(html).toContain("هنوز ردیفی اضافه نشده");
  });
  it("the ratio label is shown when the variation carries one", () => {
    const html = render(cup());
    expect(html).toContain("ratio 1 : 2");
  });
});
