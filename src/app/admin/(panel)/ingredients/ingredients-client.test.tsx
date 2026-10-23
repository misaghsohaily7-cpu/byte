/**
 * ingredients-client.test.tsx — UI2 promotion-queue contract.
 *
 * No jsdom in this repo (no new deps): the interactive layer (typing, dialog
 * open/close, the fetch round-trip) can't be event-tested, so the contract is
 * pinned where it's decidable — the pure queue rule, the PATCH payload (one
 * builder for edit AND promote), and the queue table's server-rendered
 * markup. The full create→promote→gone cycle is verified LIVE against the
 * API instead (see the task report).
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  BulkBar,
  EditDraft,
  PromotionQueue,
  needsMapping,
  patchPayloadFromDraft,
  usesDoughWaterFactor,
  type BulkBarDraft,
} from "./ingredients-client";
import { IngredientTable } from "./ingredient-table";
import type { IngredientRow } from "./ingredients-client";

/* ── fixtures ──────────────────────────────────────────────────── */
const sandbox = (id: string, usage = 0): IngredientRow => ({
  id,
  nameFa: `ماده سندباکس ${id}`,
  nameEn: `Sandbox ${id}`,
  type: "other",
  waterFactor: 0,
  unit: "g",
  usageCount: usage,
  foodonId: null,
  gtin: null,
  densityGperMl: null,
  defaultGroupJson: null,
  verticalIds: [],
  allergenTagSlugs: [],
  tagSlugs: [],
  tagGroups: [],
  caloriesPer100g: null,
  proteinPer100g: null,
  carbsPer100g: null,
  fatPer100g: null,
  fiberPer100g: null,
  nutritionSource: null,
  nutritionUpdatedAt: null,
});

const mapped: IngredientRow = { ...sandbox("flour-1"), verticalIds: ["bakery"] };

describe("ingredient registry table", () => {
  it("shows calories per 100 g beside each ingredient and omits the dough-water column", () => {
    const rows: IngredientRow[] = [
      { ...sandbox("flour-1"), caloriesPer100g: 340.5 },
      { ...sandbox("unknown-kcal"), caloriesPer100g: null },
    ];
    const html = renderToString(
      <IngredientTable
        visibleRows={rows}
        totalRows={rows.length}
        loading={false}
        selected={new Set()}
        vertical=""
        tagFilter=""
        allVisibleSelected={false}
        onToggleAllVisible={() => {}}
        onToggleSelected={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
        onClearFilters={() => {}}
      />,
    );

    expect(html).toContain("Calories / 100 g");
    expect(html).toContain("340.5 kcal");
    expect(html).toContain("Calories per 100 g are unknown");
    expect(html).not.toContain("Dough water");
  });
});

describe("dough water factor scope", () => {
  it("is relevant only to liquid roles in bakery or pastry formulas", () => {
    expect(usesDoughWaterFactor({ verticalIds: ["bakery"], defaultGroupJson: { bakery: "LIQUIDS" } })).toBe(true);
    expect(usesDoughWaterFactor({ verticalIds: ["pastry"], defaultGroupJson: { pastry: "LIQUIDS" } })).toBe(true);
    expect(usesDoughWaterFactor({ verticalIds: ["cooking"], defaultGroupJson: { cooking: "LIQUID" } })).toBe(false);
    expect(usesDoughWaterFactor({ verticalIds: ["bakery"], defaultGroupJson: { bakery: "FATS" } })).toBe(false);
    expect(usesDoughWaterFactor({ verticalIds: ["health"], defaultGroupJson: null })).toBe(false);
  });
});

describe("UI2 — needsMapping (the queue rule)", () => {
  it("a row with NO world is sandbox material", () => {
    expect(needsMapping(sandbox("x"))).toBe(true);
    expect(needsMapping({ verticalIds: [] })).toBe(true);
  });
  it("a row with any world is promoted", () => {
    expect(needsMapping(mapped)).toBe(false);
    expect(needsMapping({ verticalIds: ["shared"] })).toBe(false);
  });
  it("the queue filter is exactly the sandbox rows", () => {
    const rows = [sandbox("a"), mapped, sandbox("b", 3)];
    expect(rows.filter(needsMapping).map((r) => r.id)).toEqual(["a", "b"]);
  });
});

describe("UI2 — patchPayloadFromDraft (edit ≡ promote body)", () => {
  const base: EditDraft = {
    id: "sandbox-1",
    nameFa: "  آرد آزمایشی  ",
    nameEn: " Test Flour ",
    type: "flour",
    waterFactor: 1,
    unit: "g",
    foodonId: "",
    gtin: "01234567",
    density: "",
    verticalIds: ["bakery", "pastry"],
    allergenTagSlugs: ["gluten"],
    dietaryTagSlugs: ["vegan"],
    defaultGroups: { bakery: "FLOURS" },
    kcal: "  340 ",
    protein: "11.5",
    carbs: "",
    fat: "1.2",
    fiber: "garbage",
    usageCount: 0,
  };

  it("ships the ontology slice with names trimmed and \"\" → null", () => {
    const p = patchPayloadFromDraft(base);
    expect(p.nameFa).toBe("آرد آزمایشی");
    expect(p.nameEn).toBe("Test Flour");
    expect(p.foodonId).toBe(null);
    expect(p.gtin).toBe("01234567");
    expect(p.densityGperMl).toBe(null);
    expect(p.verticalIds).toEqual(["bakery", "pastry"]);
    expect(p.defaultGroupJson).toEqual({ bakery: "FLOURS" });
  });

  it("ships BOTH tag facets — saving one never drops the other", () => {
    const p = patchPayloadFromDraft(base);
    expect(p.allergenTagSlugs).toEqual(["gluten"]);
    expect(p.dietaryTagSlugs).toEqual(["vegan"]);
  });

  it("ships nutrition as numbers, with an empty/garbage side → NULL (G1)", () => {
    const p = patchPayloadFromDraft(base);
    expect(p.nutritionPer100).toEqual({
      kcal: 340, // trimmed whitespace still parses
      protein: 11.5,
      carbs: null, // empty = unknown, never 0
      fat: 1.2,
      fiber: null, // unparseable = unknown, never 0
    });
  });

  it("promotion = verticals gained: the same builder serves both flows", () => {
    // a sandbox draft promoted with one world + a panel
    const promoted: EditDraft = { ...base, verticalIds: ["coffee"], kcal: "300" };
    const p = patchPayloadFromDraft(promoted);
    expect(p.verticalIds).toEqual(["coffee"]);
    expect(p.nutritionPer100.kcal).toBe(300);
    // and the queue would drop it, by the rule above
    expect(needsMapping({ verticalIds: p.verticalIds })).toBe(false);
  });
});

describe("UI2 — PromotionQueue render contract", () => {
  // React emits comment nodes around interpolated text (1<!-- --> sandbox…);
  // strip them so plain-substring assertions see the rendered sentence
  const clean = (html: string) => html.replace(/<!--\s*-->/g, "");

  it("renders one row per sandbox ingredient with PROMOTE and DELETE", () => {
    const html = clean(
      renderToString(
        <PromotionQueue
          rows={[sandbox("a"), sandbox("b", 2)]}
          onPromote={() => {}}
          onDelete={() => {}}
          busy={null}
        />,
      ),
    );
    expect(html).toContain("Sandbox a");
    expect(html).toContain("Sandbox b");
    // the CSS uppercases these visually; the DOM text is mixed case
    expect(html).toContain("Promote ·");
    expect(html).toContain("Delete ·");
    expect(html).toContain("ارتقا");
    // the bilingual count badge
    expect(html).toContain("2 sandbox ingredients");
    expect(html).toContain("ماده سندباکس");
  });

  it("renders the bilingual empty state when the queue is drained", () => {
    const html = renderToString(
      <PromotionQueue rows={[]} onPromote={() => {}} onDelete={() => {}} busy={null} />,
    );
    expect(html).toContain("No sandbox ingredients");
    expect(html).toContain("هیچ ماده سندباکس وجود ندارد");
    expect(html).not.toContain("Promote ·");
  });

  it("carries the honesty note — sandbox rows are invisible to pickers", () => {
    const html = clean(
      renderToString(
        <PromotionQueue
          rows={[sandbox("only-sandbox")]}
          onPromote={() => {}}
          onDelete={() => {}}
          busy={null}
        />,
      ),
    );
    // the singular count, and why these rows need promoting at all
    expect(html).toContain("1 sandbox ingredient");
    expect(html).toContain("no world, invisible to pickers");
    // (a PROMOTED row never reaches this table — the parent filters with
    // needsMapping, pinned above)
  });
});

describe("UI4 — BulkBar render contract", () => {
  const clean = (html: string) => html.replace(/<!--\s*-->/g, "");

  const verticals = [
    { id: "bakery", nameFa: "نان", nameEn: "Bakery" },
    { id: "coffee", nameFa: "قهوه", nameEn: "Coffee" },
  ];
  const tags = [
    { id: "t1", slug: "gluten", nameFa: "گلوتن", nameEn: "Gluten", group: "allergen" },
    { id: "t2", slug: "vegan", nameFa: "وگان", nameEn: "Vegan", group: "dietary" },
  ];
  const emptyDraft: BulkBarDraft = { verticalIds: [], groups: {}, tagSlugs: [], overwrite: false };

  const render = (draft: BulkBarDraft, vocab: Record<string, string[]> = {}) =>
    clean(
      renderToString(
        <BulkBar
          count={3}
          verticals={verticals}
          draft={draft}
          vocab={vocab}
          tagOptions={tags}
          busy={false}
          onToggleVertical={() => {}}
          onSetGroup={() => {}}
          onToggleTag={() => {}}
          onToggleOverwrite={() => {}}
          onApply={() => {}}
          onClear={() => {}}
        />,
      ),
    );

  it("advertises the conservative policy and the selection count", () => {
    const html = render(emptyDraft);
    expect(html).toContain("3 selected");
    expect(html).toContain("انتخاب‌شده");
    expect(html).toContain("add worlds · fill groups (overwrite opt-in) · append tags");
    expect(html).toContain("overwrite existing groups");
  });

  it("renders the world + facet-tag choices", () => {
    const html = render(emptyDraft);
    expect(html).toContain("bakery");
    expect(html).toContain("coffee");
    expect(html).toContain("gluten");
    expect(html).toContain("vegan");
  });

  it("disables Apply on an empty op and leaves overwrite unchecked by default", () => {
    const html = render(emptyDraft);
    // React renders the disabled attribute as disabled=""
    expect(html).toContain('disabled=""');
    // the checkbox input is present and NOT checked in the default draft
    expect(html).toMatch(/type="checkbox"(?![^>]*checked)/);
  });

  it("enables Apply once the draft carries an op", () => {
    const html = render({ ...emptyDraft, verticalIds: ["bakery"] });
    expect(html).toContain("Apply to 3");
    // the Apply button is no longer disabled (only Apply ever is)
    expect(html).not.toContain('disabled=""');
  });

  it("renders one group select per chosen world that has a palette", () => {
    const html = render(
      { ...emptyDraft, verticalIds: ["bakery"] },
      { bakery: ["FLOURS", "LIQUIDS"] },
    );
    expect(html).toContain("group for bakery");
  });
});
