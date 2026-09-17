/**
 * drinks-builder.test.tsx — R2b-5 render contract.
 *
 * Node env, NO jsdom: the surface renders through react-dom/server. The
 * claims that matter: the MIX vocabulary (9 groups) is present, the
 * dough/kitchen/clinical vocabularies are NOT, the SAME shared ratio core
 * as coffee is live (parts × scale, per-row share %), the SERVE readout
 * comes from the family serveParamsJson, and the zero-proof promise holds
 * — no spirit vocabulary anywhere on the surface.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DrinksBuilder } from "./drinks-builder";
import { DRINKS_GROUPS } from "@/lib/admin/builder-formula";
import type { PickerIngredient, RegistryBundle } from "./bread-builder";

/* ── fixtures: a citrus soda on a 120 g/part scale ─────────────── */
const base: PickerIngredient = {
  id: "soda-water", nameFa: "آب گازدار", nameEn: "Soda water", type: "water",
  waterFactor: 1, verticalIds: ["drinks"],
  defaultGroups: { drinks: "BASE" },
};
const juice: PickerIngredient = {
  id: "lime-juice", nameFa: "آب لیمو", nameEn: "Lime juice", type: "additive",
  waterFactor: 0.9, verticalIds: ["drinks"],
  defaultGroups: { drinks: "JUICES" },
};
const herb: PickerIngredient = {
  id: "mint", nameFa: "نعناع", nameEn: "Mint", type: "additive",
  waterFactor: 0, verticalIds: ["drinks"],
  defaultGroups: { drinks: "HERBS" },
};

const SERVE = {
  glass_en: "Highball",
  glass_fa: "هایبال",
  ice: true,
  serve_temp: "iced" as const,
  note_en: "garnish with a wedge",
};

function render(formula: unknown[], opts: { target?: number; serve?: unknown } = {}) {
  const variation = {
    id: "v1", slug: "lime-soda", nameFa: "سودای لیمو", nameEn: "Lime soda", source: "",
    targetPieces: 1, targetWeightPerPieceG: opts.target ?? 120,
    fermentType: "room", fermentHours: 0, fermentTempC: 22,
    steps: [], published: false, isPro: false, statusFa: "draft", statusEn: "draft",
    proNotesFa: null, proNotesEn: null,
    prefermentType: null, prefermentFlourPct: null, prefermentHydrationPct: null,
    prefermentYeastPct: null, starterHydrationPct: null,
    topping: null, bakingProfile: null,
    measureMode: "ratio", ratioLabel: null,
    formula, updatedAt: "",
  };
  return renderToString(
    <DrinksBuilder
      recipeId="r1"
      verticalId="drinks"
      serveParams={opts.serve ?? SERVE}
      variations={[variation as never]}
      selectedId="v1"
      onSelect={() => {}}
      onPatch={() => {}}
      onVariationsChange={() => {}}
      registries={{
        verticals: [{ id: "drinks", nameFa: "نوشیدنی", nameEn: "DRINKS" }],
        tags: [],
        ingredients: [base, juice, herb],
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
const glass = () => [partRow(base, 2), partRow(juice, 1), partRow(herb, 0.5)];

/* ── surface identity ─────────────────────────────────────────── */
describe("DrinksBuilder render — identity", () => {
  it("DRINKS-branded header + MIX.FORMULA + MODE: RATIO", () => {
    const html = render(glass());
    expect(html).toContain("DRINKS.BUILDER");
    expect(html).toContain("نوشیدنی");
    expect(html).toContain("MIX.FORMULA");
    expect(html).toContain("MODE: RATIO");
  });

  it("R2b-6 — the shared sandbox toggle lives in the header", () => {
    const html = render(glass());
    expect(html).toContain("REGISTRY ⇄ SANDBOX");
    expect(html).toContain("رجیستری ⇄ سندباکس");
  });

  it("the R2b-5 contract — forbidden vocabularies are absent", () => {
    const html = render(glass());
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

  it("all ten mix chips, bilingual (REG1a +DISTILLATES)", () => {
    const html = render(glass());
    for (const g of DRINKS_GROUPS) {
      expect(html).toContain(g.key);
      expect(html).toContain(g.fa);
    }
  });
});

/* ── the same shared ratio core as coffee, pinned live ────────── */
describe("DrinksBuilder render — the shared ratio core", () => {
  it("2 + 1 + 0.5 parts @120 → parts 3.5 · grams 420 · 240/120/60 g", () => {
    const html = render(glass());
    expect(html).toContain("parts 3.5");
    expect(html).toContain("scale 120 g/part");
    expect(html).toContain("grams 420");
    expect(html).toContain(">240<");
    expect(html).toContain(">120<");
    expect(html).toContain(">60<");
  });
  it("share % per ingredient (57.1 / 28.6 / 14.3)", () => {
    const html = render(glass());
    expect(html).toContain("Soda water 57.1%");
    expect(html).toContain("Lime juice 28.6%");
    expect(html).toContain("Mint 14.3%");
  });
  it("an empty glass reads 0/0 with no NaN, no fake share", () => {
    const html = render([]);
    expect(html).toContain("parts 0");
    expect(html).toContain("grams 0");
    expect(html).toContain("No rows added yet");
  });
  it("scale falls back to 100 g/part when the variation target is unset", () => {
    const html = render(glass(), { target: 0 });
    expect(html).toContain("scale 100 g/part");
  });
});

/* ── SERVE readout (family field, parsed defensively) ─────────── */
describe("DrinksBuilder render — SERVE readout", () => {
  it("glass · ice · serve_temp from serveParamsJson", () => {
    const html = render(glass());
    expect(html).toContain("serve Highball · ice · iced");
  });
  it("a hot drink without ice composes without the token", () => {
    const html = render(glass(), { serve: { glass_en: "Mug", serve_temp: "hot" } });
    expect(html).toContain("serve Mug · hot");
  });
  it("missing serve facts read —, never invented", () => {
    // false is not nullish, so it reaches the component as "no payload"
    const html = render(glass(), { serve: false });
    expect(html).toContain("serve —");
  });
  it("malformed serve payload is swallowed safely (still —)", () => {
    const html = render(glass(), { serve: 42 });
    expect(html).toContain("serve —");
  });
});

/* ── save + provenance ────────────────────────────────────────── */
describe("DrinksBuilder render — save + provenance", () => {
  it("the save bar names the row count and the locked parts unit", () => {
    const html = render(glass());
    expect(html).toContain("Save rows (3)");
    expect(html).toContain("parts unit is locked (ratio mode)");
  });
  it("registry rows are marked; R2b-6 sandbox rows carry the needs-mapping badge AND their share", () => {
    // R2b-6: sandbox = the ingredient belongs to no world (uncurated) —
    // it still participates in the ratio summary exactly like a registry row
    const html = render([
      partRow(base, 2),
      {
        ingredientId: "mystery-mix",
        bakersPct: 1,
        isFlour: false,
        isWater: false,
        unit: "part",
        ingredient: {
          id: "mystery-mix", nameFa: "نامشخص", nameEn: "Mystery mix", type: "additive",
          waterFactor: 0, verticalIds: [], defaultGroups: {},
        },
      },
    ]);
    expect(html).toContain("reg✓");
    expect(html).toContain("needs mapping");
    expect(html).toContain("نیاز به نگاشت");
    // the sandbox row's share is computed, not dropped
    expect(html).toContain("Mystery mix 33.3%");
  });
  it("the CRUMB empty state is bilingual", () => {
    const html = render([]);
    expect(html).toContain("هنوز ردیفی اضافه نشده");
  });
});
