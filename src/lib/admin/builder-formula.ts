/**
 * builder-formula.ts — R2b-2: the SHARED pure layer under the vertical builders.
 *
 * Bakery and pastry are not bread-clones of each other, but they DO share one
 * referee: the lone-flour lock, the Σ-flour = 100 verdict, and group
 * resolution (curated defaultGroupJson → registry type → OTHER). Extracted
 * here from bakery-builder so R2b-2's PastryBuilder inherits them instead of
 * forking them. No React, no DB — pinned by vitest.
 *
 * Pastry-only math (the RATIO READOUTS) also lives here: SUGAR:FLOUR,
 * FAT:FLOUR, EGG:FLOUR computed from GROUP sums — pastry's signature, the way
 * hydration is bakery's.
 */

import { INGREDIENT_GROUP_VOCAB } from "@/lib/admin/vertical-builders";
import { UNITS, toGramsPer, type UnitKey } from "@/lib/units";

/* ── group resolution ─────────────────────────────────────────── */

/** Minimal registry projection — PickerIngredient satisfies this structurally. */
export type BuilderIngredient = {
  type: string;
  defaultGroups?: Record<string, string> | null;
};

/** Registry-type → group fallback, per vertical (vocabulary differs!). */
const TYPE_GROUPS: Record<string, Record<string, string>> = {
  bakery: {
    flour: "FLOURS",
    water: "LIQUIDS",
    leaven: "LEAVENING",
    salt: "SALT",
    fat: "FATS",
    additive: "ADD-INS",
  },
  pastry: {
    flour: "FLOURS",
    water: "LIQUIDS",
    // yeast is NOT a chemical leavener — pastry has no ferment vocabulary
    leaven: "OTHER",
    // pastry vocabulary has no SALT group; salt's role is flavor
    salt: "FLAVORINGS",
    fat: "FATS",
    // sugar/egg/dairy resolve via curated defaultGroupJson, else OTHER
    additive: "OTHER",
  },
  cooking: {
    // in a pot, flour IS the base (breading/paste role) — not a dough metric
    flour: "BASE",
    water: "LIQUID",
    leaven: "OTHER",
    salt: "SEASONING",
    fat: "FAT",
    additive: "OTHER",
  },
  health: {
    // clinical palette: flour is a GRAIN here, water a FLUID — no dough roles
    flour: "GRAINS",
    water: "FLUIDS",
    leaven: "OTHER",
    // the health palette has no SALT group; salt is OTHER until curated
    salt: "OTHER",
    fat: "FATS",
    additive: "OTHER",
  },
  coffee: {
    // the bar palette is bean-first: the registry has no bean type yet, so
    // only water resolves by type — everything else waits for curation (G1)
    flour: "OTHER",
    water: "WATER",
    leaven: "OTHER",
    salt: "OTHER",
    fat: "OTHER",
    additive: "OTHER",
  },
  drinks: {
    flour: "BASE",
    water: "BASE",
    leaven: "OTHER",
    salt: "OTHER",
    fat: "OTHER",
    additive: "OTHER",
  },
};

export const BAKERY_GROUPS: { key: string; fa: string }[] = [
  { key: "FLOURS", fa: "آردها" },
  { key: "LIQUIDS", fa: "مایعات" },
  { key: "LEAVENING", fa: "ورزآورنده" },
  { key: "SALT", fa: "نمک" },
  { key: "FATS", fa: "چربی‌ها" },
  { key: "SWEETENERS", fa: "شیرین‌کننده" },
  { key: "ADD-INS", fa: "افزودنی‌ها" },
  // REG1a — nuts & seeds on the sweet surfaces
  { key: "NUTS_SEEDS", fa: "بذرها و آجیل" },
  { key: "OTHER", fa: "دیگر" },
];

export const PASTRY_GROUPS: { key: string; fa: string }[] = [
  { key: "FLOURS", fa: "آردها" },
  { key: "SUGARS", fa: "شکرها" },
  { key: "FATS", fa: "چربی‌ها" },
  { key: "EGGS", fa: "تخم‌مرغ‌ها" },
  { key: "DAIRY", fa: "لبنیات" },
  { key: "LIQUIDS", fa: "مایعات" },
  { key: "LEAVENERS", fa: "ورزآورنده‌های شیمیایی" },
  { key: "FLAVORINGS", fa: "طعم‌دهنده‌ها" },
  { key: "FILLINGS", fa: "پرکننده‌ها" },
  { key: "TOPPINGS", fa: "رویه‌ها" },
  // REG1a — nuts & seeds on the sweet surfaces
  { key: "NUTS_SEEDS", fa: "بذرها و آجیل" },
  { key: "OTHER", fa: "دیگر" },
];

/** R2b-3 — the kitchen palette. Cooking has NO dough math: these groups speak
 *  pot-to-plate, and the type fallbacks above never reference flour metrics. */
export const COOKING_GROUPS: { key: string; fa: string }[] = [
  { key: "PROTEIN", fa: "پروتئین" },
  { key: "VEGETABLES", fa: "سبزیجات" },
  { key: "BASE", fa: "پایه" },
  { key: "SAUCE", fa: "سس" },
  { key: "LIQUID", fa: "مایع" },
  { key: "FAT", fa: "چربی" },
  { key: "SEASONING", fa: "چاشنی" },
  { key: "HERBS", fa: "سبزی‌معطر" },
  { key: "GARNISH", fa: "تزئین" },
  { key: "OTHER", fa: "دیگر" },
];

/** R2b-4 — the clinical palette (EU food-group language, never dough roles). */
export const HEALTH_GROUPS: { key: string; fa: string }[] = [
  { key: "PROTEIN", fa: "پروتئین" },
  { key: "PRODUCE", fa: "میوه و سبزی" },
  { key: "GRAINS", fa: "غلات" },
  { key: "DAIRY", fa: "لبنیات" },
  { key: "FATS", fa: "چربی‌ها" },
  { key: "SWEETENERS", fa: "شیرین‌کننده‌ها" },
  { key: "FLUIDS", fa: "مایعات" },
  // REG1a — herbal distillates (rose water, orange blossom …): floral
  // waters, NOT spirits — the platform stays non-alcoholic by design
  { key: "DISTILLATES", fa: "عرقیات" },
  { key: "OTHER", fa: "دیگر" },
];

/** R2b-5 — the bar palettes. Both are ratio worlds: groups describe what
 *  GOES INTO the cup, never dough roles. The platform is NON-ALCOHOLIC —
 *  there is deliberately no ABV/alcohol vocabulary anywhere (G1 honesty). */
export const COFFEE_GROUPS: { key: string; fa: string }[] = [
  { key: "BEANS", fa: "دانه‌های قهوه" },
  { key: "WATER", fa: "آب" },
  { key: "MILK", fa: "شیر" },
  { key: "SWEETENERS", fa: "شیرین‌کننده‌ها" },
  { key: "SYRUPS", fa: "شربت‌ها" },
  { key: "SPICES", fa: "ادویه‌ها" },
  { key: "ICE", fa: "یخ" },
  { key: "OTHER", fa: "دیگر" },
];

export const DRINKS_GROUPS: { key: string; fa: string }[] = [
  { key: "BASE", fa: "پایه" },
  { key: "JUICES", fa: "آب‌میوه‌ها" },
  { key: "SYRUPS", fa: "شربت‌ها" },
  { key: "HERBS", fa: "گیاهان معطر" },
  { key: "SPICES", fa: "ادویه‌ها" },
  { key: "SODA", fa: "سودا" },
  { key: "ICE", fa: "یخ" },
  { key: "GARNISH", fa: "تزئین" },
  // REG1a — herbal distillates (rose water, orange blossom …): floral
  // waters, NOT spirits — the platform stays non-alcoholic by design
  { key: "DISTILLATES", fa: "عرقیات" },
  { key: "OTHER", fa: "دیگر" },
];

/** The unit palette offered per kitchen row (registry vocabulary, task-pinned). */
export const COOKING_UNIT_KEYS: UnitKey[] = ["g", "ml", "piece", "cup", "tsp", "tbsp"];

export function groupsForVertical(verticalId: string): { key: string; fa: string }[] {
  if (verticalId === "pastry") return PASTRY_GROUPS;
  if (verticalId === "cooking") return COOKING_GROUPS;
  if (verticalId === "health") return HEALTH_GROUPS;
  if (verticalId === "coffee") return COFFEE_GROUPS;
  if (verticalId === "drinks") return DRINKS_GROUPS;
  return BAKERY_GROUPS;
}

/**
 * Group for an ingredient in a vertical: ONT1 curated default → registry type
 * map → OTHER. Curated values outside the vertical's vocabulary are REJECTED
 * (G10) and fall through to the type map.
 */
export function groupOfIngredient(
  ing: BuilderIngredient | undefined | null,
  verticalId: string,
): string {
  if (!ing) return "OTHER";
  const vocab = INGREDIENT_GROUP_VOCAB[verticalId] ?? INGREDIENT_GROUP_VOCAB.bakery;
  const curated = ing.defaultGroups?.[verticalId];
  if (curated && vocab.includes(curated)) return curated;
  return (TYPE_GROUPS[verticalId] ?? TYPE_GROUPS.bakery)[ing.type] ?? "OTHER";
}

/* ── the flour referee (shared by bakery + pastry) ────────────── */

/**
 * The flour lock: with EXACTLY ONE flour row it is the 100% BASE — forced,
 * immutable, everything else is relative to it. Two or more flours form a
 * BLEND the baker balances by hand, so values stay as stored (the Σ-flour
 * verdict below is the referee). Pure + generic over the row type.
 */
export function applyFlourLock<Row extends { bakersPct: number }>(
  rows: Row[],
  isFlour: (row: Row) => boolean,
): Row[] {
  const flours = rows.filter(isFlour);
  if (flours.length !== 1) return rows;
  const only = flours[0];
  return rows.map((r) => (r === only ? { ...r, bakersPct: 100 } : r));
}

/** The Σ-flour verdict line — one wording, both builders. */
export function flourVerdict(flourPct: number): { ok: boolean; text: string } {
  const ok = Math.abs(flourPct - 100) < 0.01;
  return {
    ok,
    text: ok ? "Σ FLOUR = 100 ✓" : `Σ FLOUR ${flourPct.toFixed(1)}% ≠ 100 — FIX THE BLEND`,
  };
}

/* ── pastry signature: the RATIO READOUTS (pure) ──────────────── */

export type GroupedRow = { group: string; bakersPct: number };

export function sumGroupPct(rows: GroupedRow[], group: string): number {
  return rows.filter((r) => r.group === group).reduce((s, r) => s + r.bakersPct, 0);
}

/**
 * One ratio chip: numerator Σ against flour Σ as "0.85 : 1".
 * Absent (no group rows / no flour) → null, and the surface renders "—".
 */
export function ratioReadout(numeratorPct: number, flourPct: number): string | null {
  if (flourPct <= 0 || numeratorPct <= 0) return null;
  return `${(numeratorPct / flourPct).toFixed(2)} : 1`;
}

export type PastryRatios = { sugar: string | null; fat: string | null; egg: string | null };

/** SUGAR:FLOUR · FAT:FLOUR · EGG:FLOUR from GROUP sums. */
export function pastryRatios(rows: GroupedRow[]): PastryRatios {
  const flour = sumGroupPct(rows, "FLOURS");
  return {
    sugar: ratioReadout(sumGroupPct(rows, "SUGARS"), flour),
    fat: ratioReadout(sumGroupPct(rows, "FATS"), flour),
    egg: ratioReadout(sumGroupPct(rows, "EGGS"), flour),
  };
}

/* ── R2b-3 kitchen Σ WEIGHT math (pure, ONE documented rule) ──────
 *
 * Σ WEIGHT converts every row to grams through the units registry
 * (@/lib/units water basis: g=1 · ml=1 · tsp=5 · tbsp=15 · cup=240 · kg/l
 * scaled). VOLUME rows are additionally multiplied by the ingredient's
 * curated densityGperMl WHEN PRESENT (olive oil 100 ml → 92 g), else
 * water-equivalent (ml of stock/water ≈ 1 g — disclosed). COUNT/ratio
 * units (piece, pct, part) are NOT mass-convertible: they are EXCLUDED
 * from the sum and reported as `countOnly` so the surface discloses them
 * as "+N count-only" instead of silently shrinking them into grams.
 */

export type KitchenMassRow = {
  amount: number;
  unit: string;
  /** registry density (g/ml) — only volume rows consume it */
  densityGperMl?: number | null;
};

/** Grams for one kitchen row — null = not mass-convertible (count/ratio). */
export function kitchenGramsOf(row: KitchenMassRow): number | null {
  const per = toGramsPer(row.unit);
  if (per === null) return null;
  const isVolume = row.unit in UNITS && UNITS[row.unit as UnitKey].kind === "volume";
  const density = isVolume && row.densityGperMl && row.densityGperMl > 0 ? row.densityGperMl : 1;
  return row.amount * per * density;
}

export function kitchenSummary(rows: KitchenMassRow[]): { totalG: number; countOnly: number } {
  let totalG = 0;
  let countOnly = 0;
  for (const r of rows) {
    const g = kitchenGramsOf(r);
    if (g === null) countOnly += 1;
    else totalG += g;
  }
  return { totalG, countOnly };
}

/** Σ ÷ servings — servings ≤ 0 renders "—", never NaN/∞. */
export function perServingChip(totalG: number, servings: number): string | null {
  if (servings <= 0 || !Number.isFinite(totalG)) return null;
  return `${(totalG / servings).toFixed(0)} g`;
}

/* ── R2b-4 clinical macro math (pure, NEVER invents numbers) ──────
 *
 * A row's macros are grams × per-100g registry facts ÷ 100 — and ONLY
 * that. Grams come from the kitchen rule above (null for count rows);
 * facts come from the ONT1 nutrition columns, which are pending until
 * ONT3. Anything unknown stays null and the surface renders "—" with a
 * "nutrition pending · ONT3" disclosure. Sums aggregate ONLY the rows
 * with data (a partial total is labelled by `covered`/`total`); no row
 * is ever guessed into the arithmetic.
 */

export type NutritionFacts = {
  caloriesPer100g?: number | null;
  proteinPer100g?: number | null;
  carbsPer100g?: number | null;
  fatPer100g?: number | null;
};

export type RowMacros = {
  kcal: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
};

/** One row's macros — null kcal (and every macro) when unknown. */
export function rowMacros(grams: number | null, facts: NutritionFacts): RowMacros {
  if (grams === null || grams < 0 || facts.caloriesPer100g == null) {
    return { kcal: null, protein: null, carbs: null, fat: null };
  }
  const scale = grams / 100;
  const per100 = (v?: number | null) => (v == null ? null : v * scale);
  return {
    kcal: facts.caloriesPer100g * scale,
    protein: per100(facts.proteinPer100g),
    carbs: per100(facts.carbsPer100g),
    fat: per100(facts.fatPer100g),
  };
}

export type NutritionSummary = RowMacros & {
  covered: number;
  total: number;
  /** rows exist whose kcal is still unknown (ONT3 pending or count-only) */
  pending: boolean;
};

/** Σ over the rows WITH data; null when no row is covered (never 0-lie). */
export function nutritionSummary(rows: RowMacros[]): NutritionSummary {
  let covered = 0;
  let kcal = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  let hasP = false;
  let hasC = false;
  let hasF = false;
  for (const r of rows) {
    if (r.kcal !== null) {
      covered += 1;
      kcal += r.kcal;
    }
    if (r.protein !== null) { protein += r.protein; hasP = true; }
    if (r.carbs !== null) { carbs += r.carbs; hasC = true; }
    if (r.fat !== null) { fat += r.fat; hasF = true; }
  }
  return {
    kcal: covered > 0 ? kcal : null,
    protein: hasP ? protein : null,
    carbs: hasC ? carbs : null,
    fat: hasF ? fat : null,
    covered,
    total: rows.length,
    pending: covered < rows.length,
  };
}

/** Per-serving macro chips — nulls propagate (never NaN). */
export function perServingMacros(s: NutritionSummary, servings: number): RowMacros {
  if (servings <= 0) return { kcal: null, protein: null, carbs: null, fat: null };
  const div = (v: number | null) => (v === null ? null : v / servings);
  return { kcal: div(s.kcal), protein: div(s.protein), carbs: div(s.carbs), fat: div(s.fat) };
}

/* ── R2b-5 shared ratio core (coffee + drinks live on it) ────────
 *
 * Ratio mode stores PARTS in the bakersPct column with unit "part"
 * (registry kind "ratio", locked from the unit selects). A ratio recipe
 * scales to real quantities with ONE number: grams per 1 part. The scale
 * defaults to the variation's target weight (targetWeightPerPieceG) when
 * set, else 100 g/part — never guessed from anything else.
 */

/** grams = parts × scale — exact by construction, no magic. */
export function partsToGrams(parts: number, scaleGperPart: number): number {
  return parts * scaleGperPart;
}

/** SCALE default: the variation's per-piece target when positive, else 100. */
export function defaultScaleGperPart(targetWeightPerPieceG?: number | null): number {
  return targetWeightPerPieceG && targetWeightPerPieceG > 0 ? targetWeightPerPieceG : 100;
}

export type RatioSummary = {
  totalParts: number;
  totalGrams: number;
  /** index-aligned % of the cup per row — null when nothing is poured yet */
  shares: (number | null)[];
};

export function ratioSummary(rows: { parts: number }[], scaleGperPart: number): RatioSummary {
  const totalParts = rows.reduce((s, r) => s + r.parts, 0);
  return {
    totalParts,
    totalGrams: partsToGrams(totalParts, scaleGperPart),
    shares: rows.map((r) => (totalParts > 0 ? (r.parts / totalParts) * 100 : null)),
  };
}

/* ── R2b-6 sandbox derivation (pure) ─────────────────────────────
 *
 * AUDIT TRUTH: FormulaItem has NO sandbox columns — ingredientId is
 * required + FK'd, and no needsMapping flag exists. A sandbox row is a
 * row whose INGREDIENT is uncurated: it was created ad-hoc and belongs
 * to no world (verticalIds empty). "Needs mapping" is therefore DERIVED
 * from the ingredient's own ontology state, never stored on the row —
 * which makes it survive reloads (the previous registryIds-membership
 * badge was session-state only: getRegistries loads every ingredient,
 * so it silently flipped to reg✓ after reload).
 *
 * Promotion (world assignment + ontology mapping) is OWNED BY ONT3b —
 * this layer never writes registry data, it only classifies (G10).
 */
export function needsMapping(
  ing: { verticalIds?: string[] } | undefined | null,
): boolean {
  return !ing || (ing.verticalIds ?? []).length === 0;
}

/* ── R2b-4 dietary-conflict referee (pure) ─────────────────────
 *
 * The dietary axis (R2b-HF): `dietary` TAG GROUP slugs on the recipe vs
 * EU-14 `allergen` tag slugs carried by the formula's ingredients. The
 * map only encodes what the allergen taxonomy CAN answer — unknown
 * dietary slugs (ketogenic, renal-safe, low-fodmap …) are simply NOT
 * allergen constraints: they are pruned, never minted into conflicts.
 */

export const DIET_ALLERGEN_CONFLICTS: Record<string, string[]> = {
  "gluten-free": ["gluten"],
  "dairy-free": ["milk"],
  vegan: ["egg", "fish", "crustacean", "mollusk", "milk"],
  vegetarian: ["fish", "crustacean", "mollusk"],
};

export type DietaryConflict = { diet: string; allergen: string };

/** Deterministic (sorted, deduped) conflict list — [] when the plate is clean. */
export function dietaryConflicts(dietSlugs: string[], allergenSlugs: string[]): DietaryConflict[] {
  const present = new Set(allergenSlugs);
  const out: DietaryConflict[] = [];
  for (const diet of [...new Set(dietSlugs)].sort()) {
    for (const allergen of [...(DIET_ALLERGEN_CONFLICTS[diet] ?? [])].sort()) {
      if (present.has(allergen)) out.push({ diet, allergen });
    }
  }
  return out;
}

/* ── the dispatcher mapping (recipe-editor consumes this) ─────── */

export type BuilderSurface =
  | "bakery"
  | "pastry"
  | "cooking"
  | "health"
  | "coffee"
  | "drinks"
  | "generic";

/**
 * R2b dispatch: ALL SIX verticals now own dedicated surfaces (R2b-1..5).
 * `generic` remains the fallback for unknown/future vertical ids — and
 * BreadBuilder stays the host of the legacy per-variation form.
 */
export function builderSurfaceForVertical(
  verticalId: string | null | undefined,
): BuilderSurface {
  if (verticalId === "bakery") return "bakery";
  if (verticalId === "pastry") return "pastry";
  if (verticalId === "cooking") return "cooking";
  if (verticalId === "health") return "health";
  if (verticalId === "coffee") return "coffee";
  if (verticalId === "drinks") return "drinks";
  return "generic";
}
