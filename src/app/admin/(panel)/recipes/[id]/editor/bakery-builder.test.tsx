/**
 * bakery-builder.test.tsx — R2b-1 contract tests.
 *
 * Node env, NO jsdom (no new deps): the component renders through
 * react-dom/server renderToString — enough to pin WHAT the bakery surface
 * claims (headers, chips, locks, alarms) since the math lives in pinned
 * @/lib/bread-math and the interactions are client-side copies of the
 * already-proven BreadBuilder flows.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { getBuilderConfig } from "@/lib/admin/vertical-builders";
import {
  applyFlourLock,
  BakeryBuilder,
  BAKERY_GROUPS,
  groupOfIngredient,
} from "./bakery-builder";
import type { PickerIngredient } from "./bread-builder";

/* ── fixtures ──────────────────────────────────────────────────── */
const farina: PickerIngredient = {
  id: "farina-00", nameFa: "آرد فارینا", nameEn: "Farina 00", type: "flour",
  waterFactor: 0, verticalIds: ["bakery"], defaultGroups: { bakery: "FLOURS" },
};
const water: PickerIngredient = {
  id: "water", nameFa: "آب", nameEn: "Water", type: "water",
  waterFactor: 1, verticalIds: ["bakery"], defaultGroups: { bakery: "LIQUIDS" },
};
const yeast: PickerIngredient = {
  id: "fresh-yeast", nameFa: "مخمر تازه", nameEn: "Fresh yeast", type: "leaven",
  waterFactor: 1, verticalIds: ["bakery"], defaultGroups: { bakery: "LEAVENING" },
};
/* REG1b.5/REG1c — three seeded rows with curated waterFactors. The gate is
 * the row's bakery GROUP (LIQUIDS counts, weighted by factor), so the
 * dairy-typed milk row now counts at 0.87; butter (FATS) and egg (ADD-INS)
 * carry their factors but never enter the Σ. Registry types: milk "dairy",
 * butter "fat", egg "protein". */
const milk: PickerIngredient = {
  id: "milk-whole-pasteurized", nameFa: "شیر کامل", nameEn: "Whole milk", type: "dairy",
  waterFactor: 0.87, verticalIds: ["bakery"], defaultGroups: { bakery: "LIQUIDS" },
};
const butter: PickerIngredient = {
  id: "butter-unsalted", nameFa: "کره", nameEn: "Butter", type: "fat",
  waterFactor: 0.16, verticalIds: ["bakery"], defaultGroups: { bakery: "FATS" },
};
const egg: PickerIngredient = {
  id: "egg-whole-fresh", nameFa: "تخم‌مرغ", nameEn: "Whole egg", type: "protein",
  waterFactor: 0.74, verticalIds: ["bakery"], defaultGroups: { bakery: "ADD-INS" },
};

const row = (ing: PickerIngredient, pct: number) => ({
  ingredientId: ing.id,
  bakersPct: pct,
  isFlour: ing.type === "flour",
  isWater: ing.type === "water",
  unit: "g" as const,
  ingredient: ing,
});

/** SSR markup puts a chip's label and value in adjacent <p> elements —
 * strip tags + collapse so `label value` reads contiguous (REG1c pins). */
const txt = (html: string) =>
  html.replace(/<[^>]+>/g, " ").replace(/<!-- -->/g, "").replace(/\s+/g, " ");

function render(formula: unknown[]) {
  const variation = {
    id: "v1", slug: "trad", nameFa: "سنتی", nameEn: "Traditional", source: "",
    targetPieces: 6, targetWeightPerPieceG: 250,
    fermentType: "room", fermentHours: 0, fermentTempC: 22,
    steps: [], published: false, isPro: false, statusFa: "draft", statusEn: "draft",
    proNotesFa: null, proNotesEn: null,
    prefermentType: null, prefermentFlourPct: null, prefermentHydrationPct: null,
    prefermentYeastPct: null, starterHydrationPct: null,
    topping: null, bakingProfile: null,
    measureMode: "bakers", ratioLabel: null,
    formula, updatedAt: "",
  };
  return renderToString(
    <BakeryBuilder
      recipeId="r1"
      verticalId="bakery"
      variations={[variation as never]}
      selectedId="v1"
      onSelect={() => {}}
      onPatch={() => {}}
      onVariationsChange={() => {}}
      registries={{
        verticals: [{ id: "bakery", nameFa: "نان", nameEn: "BAKERY" }],
        tags: [],
        ingredients: [farina, water, yeast],
        recipesLight: [],
        articlesLight: [],
        productsLight: [],
      }}
    />,
  );
}

/* ── pure helpers ──────────────────────────────────────────────── */
describe("applyFlourLock", () => {
  const isF = (f: { isFlour?: boolean }) => !!f.isFlour;
  it("forces the LONE flour to the 100% base", () => {
    const out = applyFlourLock([row(farina, 55), row(water, 56)] as never, isF as never);
    expect((out[0] as { bakersPct: number }).bakersPct).toBe(100);
  });
  it("leaves ≥2-flour blends exactly as stored (the Σ check referees)", () => {
    const rows = [row(farina, 60), row({ ...farina, id: "rye", type: "flour", nameEn: "Rye" }, 40)];
    expect(applyFlourLock(rows as never, isF as never)).toBe(rows);
  });
  it("no flour → untouched reference", () => {
    const rows = [row(water, 100)];
    expect(applyFlourLock(rows as never, isF as never)).toBe(rows);
  });
});

describe("groupOfIngredient — curated default, type fallback, OTHER", () => {
  it("ONT1 defaultGroupJson wins", () => {
    const sweetAdditive: PickerIngredient = {
      ...farina, id: "honey", type: "additive", defaultGroups: { bakery: "SWEETENERS" },
    };
    expect(groupOfIngredient(sweetAdditive, "bakery")).toBe("SWEETENERS");
  });
  it("registry type is the fallback", () => {
    expect(groupOfIngredient({ ...yeast, defaultGroups: undefined }, "bakery")).toBe("LEAVENING");
  });
  it("curated values for OTHER verticals are ignored (bakery owns bakery)", () => {
    const onlyCooking: PickerIngredient = {
      ...farina, id: "tomato", type: "additive", defaultGroups: { cooking: "BASE" },
    };
    expect(groupOfIngredient(onlyCooking, "bakery")).toBe("ADD-INS");
  });
  it("unknown type → OTHER", () => {
    const mystery: PickerIngredient = { ...farina, id: "x", type: "mystery", defaultGroups: undefined };
    expect(groupOfIngredient(mystery, "bakery")).toBe("OTHER");
    expect(groupOfIngredient(null, "bakery")).toBe("OTHER");
  });
});

/* ── sections: bakery config (the gating that edit-client applies) ── */
describe("bakery section gating carries NO foreign vocabulary", () => {
  it("keeps the eight bakery islands", () => {
    expect(getBuilderConfig("bakery").sections).toEqual([
      "SCHEDULE", "EQUIPMENT", "NUTRITION", "TIPS", "FAQ", "CARE", "TROUBLESHOOT", "TEMP_GUIDE",
    ]);
  });
  it("excludes cooking/coffee/drinks sections", () => {
    const s = getBuilderConfig("bakery").sections;
    expect(s).not.toContain("SUBSTITUTIONS");
    expect(s).not.toContain("BREW_PARAMS");
    expect(s).not.toContain("SERVE_PARAMS");
  });
});

/* ── rendered contract ─────────────────────────────────────────── */
describe("BakeryBuilder render", () => {
  it("BAKERY-branded header + BAKERY.FORMULA (was FORMULA.SYS)", () => {
    const html = render([row(farina, 100), row(water, 56)]);
    expect(html).toContain("BAKERY.BUILDER");
    expect(html).toContain("BAKERY.FORMULA");
    expect(html).toContain("MODE: BAKERS");
    expect(html).not.toContain("FORMULA.SYS");
  });

  it("renders ONLY bakery vocabulary — no SUBSTITUTIONS/BREW/SERVE anywhere", () => {
    const html = render([row(farina, 100)]);
    expect(html).not.toMatch(/SUBSTITUTIONS/i);
    expect(html).not.toMatch(/BREW/i);
    expect(html).not.toMatch(/SERVE PARAMS/i);
  });

  it("all nine group chips, bilingual (REG1a +NUTS_SEEDS)", () => {
    const html = render([row(farina, 100)]);
    for (const g of BAKERY_GROUPS) {
      expect(html).toContain(g.key);
      expect(html).toContain(g.fa);
    }
  });

  it("lone flour is LOCKED: stored 55 renders as the disabled 100 base", () => {
    const html = render([row(farina, 55), row(water, 56)]);
    expect(html).toContain("disabled");
    expect(html).toMatch(/value="100"/);
  });

  it("LIVE SUMMARY carries FLOUR Σ / HYDRATION / SALT / YEAST / PER PIECE / TOTAL", () => {
    const html = render([row(farina, 100), row(water, 56), row(yeast, 2)]);
    for (const label of ["flour Σ", "hydration", "salt", "yeast", "per piece", "total"]) {
      expect(html.toLowerCase()).toContain(label.toLowerCase());
    }
    // Σ% check GREEN verdict when the flour sum is 100
    expect(html).toContain("Σ FLOUR = 100 ✓");
  });

  it("Σ% alarm goes RED for an unbalanced blend (60+30)", () => {
    const rye: PickerIngredient = { ...farina, id: "rye", nameEn: "Rye", defaultGroups: { bakery: "FLOURS" } };
    const html = render([row(farina, 60), row(rye, 30), row(water, 56)]);
    expect(html).toContain("≠ 100");
    expect(html).toContain("FIX THE BLEND");
  });

  it("empty formula shows the CRUMB art + bilingual empty line", () => {
    const html = render([]);
    expect(html).toContain("هنوز ردیفی اضافه نشده");
    expect(html).toContain("No rows added yet");
    expect(html).toContain("CRUMB");
  });

  it("[reg✓] on curated rows; R2b-6 needs-mapping badge on sandbox rows", () => {
    // R2b-6: sandbox = the ingredient belongs to no world (uncurated)
    const ghost = { ...farina, id: "ghost", nameEn: "Ghost", verticalIds: [] };
    const html = render([row(farina, 100), row(ghost, 5)]);
    expect(html).toContain("reg✓");
    expect(html).toContain("needs mapping");
    expect(html).toContain("نیاز به نگاشت");
    // the sandbox row participates in the bakery Σ like any row
    expect(html).toContain("Σ FLOUR 105.0% ≠ 100");
  });

  it("R2b-6 — the shared sandbox toggle lives in the header", () => {
    const html = render([row(farina, 100)]);
    expect(html).toContain("REGISTRY ⇄ SANDBOX");
    expect(html).toContain("رجیستری ⇄ سندباکس");
  });

  /* REG1c — owner ruling: the hydration gate widens from (type === "water")
   * to (bakery group === "LIQUIDS"), weighted by waterFactor. The four ruled
   * cases. Assertions use the chip label + value as contiguous text (the SSR
   * markup puts them in adjacent <p> elements), so a stray number elsewhere
   * on the page can never satisfy a pin. */
  it("REG1c hydration — water 50 (LIQUIDS, factor 1.0) → total 50.0%", () => {
    const html = render([row(farina, 100), row(water, 50)]);
    expect(txt(html)).toContain("hydration (total) 50.0%");
  });
  it("REG1c hydration — milk 50 (LIQUIDS, dairy-typed, factor 0.87) → total 43.5%", () => {
    // the REG1b.5 gap, closed: the dairy typing no longer excludes the row
    expect(txt(render([row(farina, 100), row(milk, 50)])).toLowerCase()).toContain("hydration (total) 43.5%");
  });
  it("REG1c hydration — butter 50 (FATS, factor 0.16) → total 0.0%", () => {
    // 50 × 0.16 would be 8.0 — the factor must NOT leak through a non-liquid group
    const t = txt(render([row(farina, 100), row(butter, 50)])).toLowerCase();
    expect(t).toContain("hydration (total) 0.0%");
    expect(t).not.toContain("8.0%");
  });
  it("REG1c hydration — egg 50 (ADD-INS, factor 0.74) → total 0.0%", () => {
    // 50 × 0.74 would be 37.0 — same: an add-in is never a hydration contributor
    const t = txt(render([row(farina, 100), row(egg, 50)])).toLowerCase();
    expect(t).toContain("hydration (total) 0.0%");
    expect(t).not.toContain("37.0%");
  });
});
