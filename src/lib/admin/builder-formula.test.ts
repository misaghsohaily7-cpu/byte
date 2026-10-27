/**
 * builder-formula.test.ts — R2b-2/3/4/5 pins for the shared builder layer.
 *
 * The flour referee, the group resolution and the pastry ratio math are the
 * contract the extracted builders inherit; R2b-3 adds the kitchen palette
 * and the ONE Σ-WEIGHT rule; R2b-4 adds the clinical palette, the macro
 * math that never invents numbers, and the dietary-conflict referee;
 * R2b-5 adds the shared ratio core (parts × scale) that coffee and drinks
 * both stand on. The dispatcher mapping lives here too so the route →
 * surface truth is pinned in one place.
 */
import { describe, expect, it } from "vitest";
import {
  applyFlourLock,
  BAKERY_GROUPS,
  builderSurfaceForVertical,
  COFFEE_GROUPS,
  COOKING_GROUPS,
  COOKING_UNIT_KEYS,
  defaultScaleGperPart,
  dietaryConflicts,
  DRINKS_GROUPS,
  flourVerdict,
  groupOfIngredient,
  groupsForVertical,
  HEALTH_GROUPS,
  kitchenGramsOf,
  kitchenSummary,
  needsMapping,
  nutritionSummary,
  partsToGrams,
  perServingChip,
  perServingMacros,
  ratioSummary,
  rowMacros,
  PASTRY_GROUPS,
  pastryRatios,
  ratioReadout,
  sumGroupPct,
  type BuilderIngredient,
} from "./builder-formula";
import { UNITS } from "@/lib/units";

describe("groupOfIngredient — pastry vocabulary, curated-first", () => {
  const flour: BuilderIngredient = {
    type: "flour",
    defaultGroups: { bakery: "FLOURS", pastry: "FLOURS" },
  };
  it("ONT1 curated default wins (sugar → SUGARS in pastry)", () => {
    const sugar: BuilderIngredient = { type: "additive", defaultGroups: { pastry: "SUGARS" } };
    expect(groupOfIngredient(sugar, "pastry")).toBe("SUGARS");
    expect(groupOfIngredient(sugar, "bakery")).toBe("ADD-INS");
  });
  it("type fallback: flour→FLOURS, fat→FATS, water→LIQUIDS", () => {
    expect(groupOfIngredient({ ...flour, defaultGroups: null }, "pastry")).toBe("FLOURS");
    expect(groupOfIngredient({ type: "fat" }, "pastry")).toBe("FATS");
    expect(groupOfIngredient({ type: "water" }, "pastry")).toBe("LIQUIDS");
  });
  it("yeast (type leaven) is NOT a chemical LEAVENER in pastry → OTHER", () => {
    expect(groupOfIngredient({ type: "leaven" }, "pastry")).toBe("OTHER");
    // …but it stays LEAVENING in the bakery vocabulary
    expect(groupOfIngredient({ type: "leaven" }, "bakery")).toBe("LEAVENING");
  });
  it("salt has no pastry group — its type maps to FLAVORINGS", () => {
    expect(groupOfIngredient({ type: "salt" }, "pastry")).toBe("FLAVORINGS");
    expect(groupOfIngredient({ type: "salt" }, "bakery")).toBe("SALT");
  });
  it("curated value outside the vertical vocabulary is rejected (G10)", () => {
    const stale: BuilderIngredient = { type: "additive", defaultGroups: { pastry: "SWEETENERS" } };
    expect(groupOfIngredient(stale, "pastry")).toBe("OTHER");
  });
  it("unknown/absent ingredient → OTHER", () => {
    expect(groupOfIngredient({ type: "mystery" }, "pastry")).toBe("OTHER");
    expect(groupOfIngredient(null, "pastry")).toBe("OTHER");
  });
  it("the 12-group pastry palette is exactly the shipped vocabulary", () => {
    expect(PASTRY_GROUPS.map((g) => g.key)).toEqual([
      "FLOURS", "SUGARS", "FATS", "EGGS", "DAIRY", "LIQUIDS",
      "LEAVENERS", "FLAVORINGS", "FILLINGS", "TOPPINGS", "NUTS_SEEDS", "OTHER",
    ]);
    expect(PASTRY_GROUPS.every((g) => g.fa.length > 0)).toBe(true);
    // REG1a — the bilingual label for the new token
    expect(PASTRY_GROUPS.find((g) => g.key === "NUTS_SEEDS")?.fa).toBe("بذرها و آجیل");
    expect(BAKERY_GROUPS.map((g) => g.key)).toContain("SALT");
    expect(PASTRY_GROUPS.map((g) => g.key)).not.toContain("SALT");
    // bakery got NUTS_SEEDS too (sweet surfaces share it)
    expect(BAKERY_GROUPS.map((g) => g.key)).toContain("NUTS_SEEDS");
  });
});

describe("applyFlourLock — the shared referee logic", () => {
  const isF = (r: { isFlour?: boolean }) => !!r.isFlour;
  it("forces the LONE flour to the 100% base", () => {
    const out = applyFlourLock(
      [{ isFlour: true, bakersPct: 55 }, { isFlour: false, bakersPct: 85 }],
      isF,
    );
    expect(out[0].bakersPct).toBe(100);
  });
  it("leaves ≥2-flour blends exactly as stored (the Σ verdict referees)", () => {
    const rows = [
      { isFlour: true, bakersPct: 60 },
      { isFlour: true, bakersPct: 40 },
    ];
    expect(applyFlourLock(rows, isF)).toBe(rows);
  });
  it("no flour → untouched reference", () => {
    const rows = [{ isFlour: false, bakersPct: 100 }];
    expect(applyFlourLock(rows, isF)).toBe(rows);
  });
});

describe("flourVerdict — one wording for every builder", () => {
  it("green at exactly 100", () => {
    expect(flourVerdict(100)).toEqual({ ok: true, text: "Σ FLOUR = 100 ✓" });
  });
  it("red when the blend is off, value echoed", () => {
    const v = flourVerdict(90);
    expect(v.ok).toBe(false);
    expect(v.text).toContain("≠ 100");
    expect(v.text).toContain("90.0%");
    expect(v.text).toContain("FIX THE BLEND");
  });
});

describe("ratio readouts — the pastry signature (pure)", () => {
  it("sugar 85 / flour 100 → '0.85 : 1'", () => {
    expect(ratioReadout(85, 100)).toBe("0.85 : 1");
  });
  it("formats to two decimals (1:1 → '1.00 : 1')", () => {
    expect(ratioReadout(100, 100)).toBe("1.00 : 1");
  });
  it("absent numerator or absent flour → null (surface renders —)", () => {
    expect(ratioReadout(0, 100)).toBeNull();
    expect(ratioReadout(85, 0)).toBeNull();
  });
  it("sumGroupPct sums only the asked group", () => {
    const rows = [{ group: "SUGARS", bakersPct: 50 }, { group: "SUGARS", bakersPct: 35 }, { group: "FATS", bakersPct: 60 }];
    expect(sumGroupPct(rows, "SUGARS")).toBe(85);
    expect(sumGroupPct(rows, "EGGS")).toBe(0);
  });
  it("pastryRatios composes the three chips from group sums", () => {
    const rows = [
      { group: "FLOURS", bakersPct: 100 },
      { group: "SUGARS", bakersPct: 85 },
      { group: "FATS", bakersPct: 60 },
      { group: "EGGS", bakersPct: 50 },
    ];
    expect(pastryRatios(rows)).toEqual({
      sugar: "0.85 : 1",
      fat: "0.60 : 1",
      egg: "0.50 : 1",
    });
  });
  it("absent groups read null (egg-free formula)", () => {
    expect(
      pastryRatios([
        { group: "FLOURS", bakersPct: 100 },
        { group: "SUGARS", bakersPct: 70 },
      ]),
    ).toEqual({ sugar: "0.70 : 1", fat: null, egg: null });
  });
});

describe("builderSurfaceForVertical — the dispatcher mapping", () => {
  it("ALL SIX verticals own dedicated surfaces (R2b complete)", () => {
    expect(builderSurfaceForVertical("bakery")).toBe("bakery");
    expect(builderSurfaceForVertical("pastry")).toBe("pastry");
    expect(builderSurfaceForVertical("cooking")).toBe("cooking");
    expect(builderSurfaceForVertical("health")).toBe("health");
    expect(builderSurfaceForVertical("coffee")).toBe("coffee");
    expect(builderSurfaceForVertical("drinks")).toBe("drinks");
  });
  it("unknown/future vertical ids fall back to the generic surface", () => {
    expect(builderSurfaceForVertical(null)).toBe("generic");
    expect(builderSurfaceForVertical(undefined)).toBe("generic");
    expect(builderSurfaceForVertical("smoothie-bowls")).toBe("generic");
  });
});

/* ── R2b-4: the clinical palette + macro + conflict referee ────── */

describe("groupOfIngredient — health vocabulary", () => {
  it("type fallbacks use EU food groups: flour→GRAINS, water→FLUIDS", () => {
    expect(groupOfIngredient({ type: "flour" }, "health")).toBe("GRAINS");
    expect(groupOfIngredient({ type: "water" }, "health")).toBe("FLUIDS");
    expect(groupOfIngredient({ type: "fat" }, "health")).toBe("FATS");
    expect(groupOfIngredient({ type: "salt" }, "health")).toBe("OTHER");
    expect(groupOfIngredient({ type: "additive" }, "health")).toBe("OTHER");
  });
  it("curated health default wins (sugar → SWEETENERS)", () => {
    const sugar: BuilderIngredient = { type: "additive", defaultGroups: { health: "SWEETENERS" } };
    expect(groupOfIngredient(sugar, "health")).toBe("SWEETENERS");
  });
  it("dough-world tokens are rejected in health (G10)", () => {
    const stale: BuilderIngredient = { type: "flour", defaultGroups: { health: "FLOURS" } };
    expect(groupOfIngredient(stale, "health")).toBe("GRAINS");
  });
  it("the 9-group clinical palette is exact, bilingual and dispatched", () => {
    expect(HEALTH_GROUPS.map((g) => g.key)).toEqual([
      "PROTEIN", "PRODUCE", "GRAINS", "DAIRY", "FATS", "SWEETENERS", "FLUIDS", "DISTILLATES", "OTHER",
    ]);
    expect(HEALTH_GROUPS.every((g) => g.fa.length > 0)).toBe(true);
    // REG1a — عرقـیات (herbal waters, not spirits)
    expect(HEALTH_GROUPS.find((g) => g.key === "DISTILLATES")?.fa).toBe("عرقیات");
    expect(groupsForVertical("health")).toBe(HEALTH_GROUPS);
  });
});

describe("clinical macro math — never invents numbers", () => {
  it("row kcal = grams × per-100g ÷ 100: 100 g @ 250/100 → 250", () => {
    expect(rowMacros(100, { caloriesPer100g: 250 })).toEqual({
      kcal: 250, protein: null, carbs: null, fat: null,
    });
  });
  it("macros scale together: 200 g @ {250 kcal, P 20, C 30, F 10}", () => {
    const m = rowMacros(200, {
      caloriesPer100g: 250, proteinPer100g: 20, carbsPer100g: 30, fatPer100g: 10,
    });
    expect(m.kcal).toBeCloseTo(500, 6);
    expect(m.protein).toBeCloseTo(40, 6);
    expect(m.carbs).toBeCloseTo(60, 6);
    expect(m.fat).toBeCloseTo(20, 6);
  });
  it("null nutrition or unconvertible grams → all null (never NaN, never 0-lie)", () => {
    expect(rowMacros(100, {})).toEqual({ kcal: null, protein: null, carbs: null, fat: null });
    expect(rowMacros(100, { caloriesPer100g: null })).toEqual({ kcal: null, protein: null, carbs: null, fat: null });
    expect(rowMacros(null, { caloriesPer100g: 250 })).toEqual({ kcal: null, protein: null, carbs: null, fat: null });
  });
  it("summary: partial coverage sums only covered rows and flags pending", () => {
    const s = nutritionSummary([
      { kcal: 250, protein: 10, carbs: null, fat: null },
      { kcal: null, protein: null, carbs: null, fat: null },
    ]);
    expect(s.kcal).toBe(250);
    expect(s.covered).toBe(1);
    expect(s.total).toBe(2);
    expect(s.pending).toBe(true);
    // null macro sums stay null — a missing fact is not zero
    expect(s.carbs).toBeNull();
  });
  it("summary: nothing covered → null totals (surface renders —, no 0-lie)", () => {
    const s = nutritionSummary([{ kcal: null, protein: null, carbs: null, fat: null }]);
    expect(s.kcal).toBeNull();
    expect(s.pending).toBe(true);
  });
  it("per-serving divides every known macro; 1000 kcal ÷ 4 → 250", () => {
    const s = nutritionSummary([
      { kcal: 1000, protein: 40, carbs: 120, fat: 30 },
      { kcal: 1000, protein: 40, carbs: 120, fat: 30 },
      { kcal: 1000, protein: 40, carbs: 120, fat: 30 },
      { kcal: 1000, protein: 40, carbs: 120, fat: 30 },
    ]);
    const p = perServingMacros(s, 4);
    expect(p.kcal).toBe(1000); // Σ 4000 ÷ 4
    expect(p.protein).toBe(40); // Σ 160 ÷ 4
  });
  it("servings ≤ 0 → all null (never NaN)", () => {
    const s = nutritionSummary([{ kcal: 100, protein: null, carbs: null, fat: null }]);
    expect(perServingMacros(s, 0).kcal).toBeNull();
  });
});

describe("dietaryConflicts — the compliance referee (pure)", () => {
  it("gluten-free tag + gluten-tagged ingredient → conflict", () => {
    expect(dietaryConflicts(["gluten-free"], ["gluten"])).toEqual([
      { diet: "gluten-free", allergen: "gluten" },
    ]);
  });
  it("vegan + egg → conflict; vegan + [egg, milk] → two, deterministic", () => {
    expect(dietaryConflicts(["vegan"], ["egg"])).toEqual([{ diet: "vegan", allergen: "egg" }]);
    expect(dietaryConflicts(["vegan"], ["milk", "egg"])).toEqual([
      { diet: "vegan", allergen: "egg" },
      { diet: "vegan", allergen: "milk" },
    ]);
  });
  it("vegetarian allows egg/milk but conflicts with fish", () => {
    expect(dietaryConflicts(["vegetarian"], ["egg", "milk"])).toEqual([]);
    expect(dietaryConflicts(["vegetarian"], ["fish"])).toEqual([
      { diet: "vegetarian", allergen: "fish" },
    ]);
  });
  it("clean plate → no conflicts", () => {
    expect(dietaryConflicts(["gluten-free"], ["soy", "sesame"])).toEqual([]);
    expect(dietaryConflicts([], ["gluten"])).toEqual([]);
  });
  it("unknown dietary slugs are PRUNED, never minted into constraints (G10)", () => {
    expect(dietaryConflicts(["ketogenic", "renal-safe", "low-fodmap"], ["sesame"])).toEqual([]);
    expect(dietaryConflicts(["made-up-diet"], ["gluten"])).toEqual([]);
  });
});

/* ── R2b-3: the kitchen palette ───────────────────────────────── */

describe("groupOfIngredient — cooking vocabulary", () => {
  it("curated cooking defaults win (water→LIQUID, oil→FAT, salt→SEASONING)", () => {
    expect(groupOfIngredient({ type: "water", defaultGroups: { cooking: "LIQUID" } }, "cooking")).toBe("LIQUID");
    expect(groupOfIngredient({ type: "fat", defaultGroups: { cooking: "FAT" } }, "cooking")).toBe("FAT");
    expect(groupOfIngredient({ type: "salt", defaultGroups: { cooking: "SEASONING" } }, "cooking")).toBe("SEASONING");
  });
  it("type fallbacks: flour→BASE (breading role), additive→OTHER", () => {
    expect(groupOfIngredient({ type: "flour" }, "cooking")).toBe("BASE");
    expect(groupOfIngredient({ type: "additive" }, "cooking")).toBe("OTHER");
    expect(groupOfIngredient({ type: "leaven" }, "cooking")).toBe("OTHER");
  });
  it("no bakery/pastry token leaks into the kitchen palette (G10)", () => {
    const stale: BuilderIngredient = { type: "additive", defaultGroups: { cooking: "FLOURS" } };
    expect(groupOfIngredient(stale, "cooking")).toBe("OTHER");
  });
  it("the 10-group kitchen palette is exact, bilingual and dispatched", () => {
    expect(COOKING_GROUPS.map((g) => g.key)).toEqual([
      "PROTEIN", "VEGETABLES", "BASE", "SAUCE", "LIQUID", "FAT",
      "SEASONING", "HERBS", "GARNISH", "OTHER",
    ]);
    expect(COOKING_GROUPS.every((g) => g.fa.length > 0)).toBe(true);
    expect(groupsForVertical("cooking")).toBe(COOKING_GROUPS);
    expect(groupsForVertical("pastry")).toBe(PASTRY_GROUPS);
    expect(groupsForVertical("bakery")).toBe(BAKERY_GROUPS);
  });
  it("the kitchen unit palette exists in the units registry", () => {
    expect(COOKING_UNIT_KEYS).toEqual(["g", "kg", "oz", "lb", "ml", "l", "tsp", "tbsp", "cup", "cup_us", "cup_metric", "fl_oz", "piece", "slice"]);
    for (const u of COOKING_UNIT_KEYS) expect(u in UNITS).toBe(true);
  });
});

describe("kitchen Σ-WEIGHT math — the ONE documented rule", () => {
  it("mass rows pass through: 600 g + 300 g → Σ 900", () => {
    expect(
      kitchenSummary([
        { amount: 600, unit: "g" },
        { amount: 300, unit: "g" },
      ]),
    ).toEqual({ totalG: 900, countOnly: 0, unresolved: 0, approximate: false });
  });
  it("volume × registry density: 100 ml oil @0.92 → 92 g", () => {
    expect(kitchenGramsOf({ amount: 100, unit: "ml", densityGperMl: 0.92 })).toBeCloseTo(92, 6);
  });
  it("volume without curated density stays unresolved instead of becoming water-equivalent", () => {
    expect(kitchenGramsOf({ amount: 250, unit: "ml", densityGperMl: null })).toBeNull();
    expect(kitchenSummary([{ amount: 250, unit: "ml" }])).toEqual({ totalG: 0, countOnly: 0, unresolved: 1, approximate: false });
  });
  it("volume units need ingredient density or a specific cup portion weight", () => {
    expect(kitchenGramsOf({ amount: 2, unit: "tsp", densityGperMl: 1 })).toBe(10);
    expect(kitchenGramsOf({ amount: 1, unit: "cup", cupWeightG: 125 })).toBe(125);
  });
  it("COUNT rows are EXCLUDED and disclosed, never silently grammed", () => {
    const s = kitchenSummary([
      { amount: 450, unit: "g" },
      { amount: 3, unit: "piece" },
    ]);
    expect(s).toEqual({ totalG: 450, countOnly: 1, unresolved: 0, approximate: false });
  });
  it("per serving: Σ 900 ÷ 4 → '225 g'", () => {
    expect(perServingChip(900, 4)).toBe("225 g");
  });
  it("servings ≤ 0 → null (surface renders —, never NaN/∞)", () => {
    expect(perServingChip(900, 0)).toBeNull();
    expect(perServingChip(0, 0)).toBeNull();
  });
});

/* ── R2b-6: sandbox derivation (needs mapping = uncurated) ─────── */

describe("needsMapping — sandbox is a curation state, not storage", () => {
  it("an ingredient in no world needs mapping", () => {
    expect(needsMapping({ verticalIds: [] })).toBe(true);
  });
  it("an ingredient in any world is curated", () => {
    expect(needsMapping({ verticalIds: ["bakery"] })).toBe(false);
    expect(needsMapping({ verticalIds: ["coffee", "drinks"] })).toBe(false);
  });
  it("missing ingredient data is treated as needs-mapping (never a silent reg✓)", () => {
    expect(needsMapping(undefined)).toBe(true);
    expect(needsMapping(null)).toBe(true);
    expect(needsMapping({})).toBe(true);
  });
});

/* ── R2b-5: the shared ratio core + the bar palettes ───────────── */

describe("partsToGrams — grams = parts × scale, exactly", () => {
  it("scales a whole and a half part alike", () => {
    expect(partsToGrams(1, 90)).toBe(90);
    expect(partsToGrams(2, 90)).toBe(180);
    expect(partsToGrams(0.5, 90)).toBe(45);
  });
  it("empty cup weighs nothing (0 parts → 0 g, never NaN)", () => {
    expect(partsToGrams(0, 90)).toBe(0);
  });
});

describe("ratioSummary — Σ parts, Σ grams, per-row share", () => {
  it("pins 1 + 2 + 0.5 parts at scale 90", () => {
    const rows = [{ parts: 1 }, { parts: 2 }, { parts: 0.5 }];
    expect(ratioSummary(rows, 90)).toEqual({
      totalParts: 3.5,
      totalGrams: 315,
      shares: [
        (1 / 3.5) * 100,
        (2 / 3.5) * 100,
        (0.5 / 3.5) * 100,
      ],
    });
  });
  it("shares round to the pinned display values", () => {
    const s = ratioSummary([{ parts: 1 }, { parts: 2 }, { parts: 0.5 }], 90);
    expect(s.shares.map((x) => (x as number).toFixed(1))).toEqual([
      "28.6",
      "57.1",
      "14.3",
    ]);
  });
  it("empty rows: totals 0 and every share null (never NaN, never a fake 0%)", () => {
    expect(ratioSummary([], 90)).toEqual({ totalParts: 0, totalGrams: 0, shares: [] });
    expect(ratioSummary([{ parts: 0 }, { parts: 0 }], 90)).toEqual({
      totalParts: 0,
      totalGrams: 0,
      shares: [null, null],
    });
  });
});

describe("defaultScaleGperPart — the scale input rule", () => {
  it("a positive variation target IS the scale", () => {
    expect(defaultScaleGperPart(450)).toBe(450);
  });
  it("no target (0/null/undefined) falls back to 100 g/part", () => {
    expect(defaultScaleGperPart(0)).toBe(100);
    expect(defaultScaleGperPart(null)).toBe(100);
    expect(defaultScaleGperPart(undefined)).toBe(100);
  });
  it("negative targets are treated as unset (never a negative scale)", () => {
    expect(defaultScaleGperPart(-90)).toBe(100);
  });
});

describe("the bar palettes (R2b-5)", () => {
  it("coffee: 8 groups, bean-first, no dough vocabulary", () => {
    expect(COFFEE_GROUPS.map((g) => g.key)).toEqual([
      "BEANS",
      "WATER",
      "MILK",
      "SWEETENERS",
      "SYRUPS",
      "SPICES",
      "ICE",
      "OTHER",
    ]);
    // every group is bilingual (G5)
    expect(COFFEE_GROUPS.every((g) => g.fa.trim().length > 0)).toBe(true);
  });
  it("drinks: 10 groups for the glass", () => {
    expect(DRINKS_GROUPS.map((g) => g.key)).toEqual([
      "BASE",
      "JUICES",
      "SYRUPS",
      "HERBS",
      "SPICES",
      "SODA",
      "ICE",
      "GARNISH",
      "DISTILLATES",
      "OTHER",
    ]);
    expect(DRINKS_GROUPS.every((g) => g.fa.trim().length > 0)).toBe(true);
    // REG1a — عرقیات on the bar palette: floral waters, NOT spirits
    expect(DRINKS_GROUPS.find((g) => g.key === "DISTILLATES")?.fa).toBe("عرقیات");
  });
  it("no bar palette carries dough or spirit vocabulary (honesty)", () => {
    const all = [...COFFEE_GROUPS, ...DRINKS_GROUPS].map((g) => `${g.key} ${g.fa}`);
    expect(all.some((s) => /HYDRATION|FERMENT|FLOUR|ALCOHOL|ABV/i.test(s))).toBe(false);
  });
  it("groupsForVertical resolves the bar palettes, unknown → bakery fallback", () => {
    expect(groupsForVertical("coffee")).toBe(COFFEE_GROUPS);
    expect(groupsForVertical("drinks")).toBe(DRINKS_GROUPS);
    expect(groupsForVertical("unknown")).toBe(BAKERY_GROUPS);
  });
  it("water resolves by type into each bar palette", () => {
    const water: BuilderIngredient = {
      type: "water",
      defaultGroups: {},
    };
    expect(groupOfIngredient(water, "coffee")).toBe("WATER");
    expect(groupOfIngredient(water, "drinks")).toBe("BASE");
  });
  it("an uncurated bean falls to OTHER, never to a guessed group", () => {
    const bean: BuilderIngredient = { type: "additive", defaultGroups: {} };
    expect(groupOfIngredient(bean, "coffee")).toBe("OTHER");
    expect(groupOfIngredient(bean, "drinks")).toBe("OTHER");
  });
  it("stale curated groups outside the bar vocabulary are pruned (G10)", () => {
    // flour's old coffee:BASE no longer exists in the 8-group palette
    const flour: BuilderIngredient = {
      type: "flour",
      defaultGroups: { coffee: "BASE", drinks: "BASE" },
    };
    expect(groupOfIngredient(flour, "coffee")).toBe("OTHER");
    expect(groupOfIngredient(flour, "drinks")).toBe("BASE");
  });
});
