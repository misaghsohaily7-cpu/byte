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
});
