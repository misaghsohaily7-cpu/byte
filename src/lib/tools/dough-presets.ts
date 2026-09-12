/**
 * T3 — dough presets for the BYTE tools calculators (pure data, no DB).
 * Ported from the proven WP shortcodes; percentages are BAKER'S % for pizza
 * (flour = 100) and flour RATIOS for pasta (flour = 1). All bilingual names.
 *
 * UX2 SELECTION-SHAPE RULE — family → variant wherever variants exist (pizza
 * families, bakery recipes); flat where the unit is atomic (pasta doughs,
 * coffee methods). Pizza and bread mirror the site's Family→Variation model;
 * pasta and coffee stay single-select. Do not flatten a family into siblings
 * or nest an atomic unit just to match the other tools.
 */

export interface BilingualName {
  fa: string;
  en: string;
}

/** baker's % for the 6 non-flour rows (flour is implicitly 100) */
export interface PizzaVariantPct {
  water: number;
  yeast: number;
  malt: number;
  salt: number;
  oil: number;
  starter: number;
}

export interface PizzaVariantPreset {
  key: string;
  name: BilingualName;
  pct: PizzaVariantPct;
}

export interface PizzaFamilyPreset {
  key: string;
  name: BilingualName;
  variants: PizzaVariantPreset[];
}

/**
 * UX2 — pizza as FAMILIES with variants (the site's Family→Variation model).
 * A mapped family whose recipe has live baker's variations is replaced
 * ENTIRELY by the DB variants (single source of truth — see dough-source).
 */
export const PIZZA_FAMILIES: PizzaFamilyPreset[] = [
  {
    key: "napoletana",
    name: { fa: "ناپولیتانا", en: "Napoletana" },
    variants: [
      { key: "traditional", name: { fa: "سنتی", en: "Traditional" }, pct: { water: 62, yeast: 0.5, malt: 2, salt: 2, oil: 0, starter: 20 } },
    ],
  },
  {
    key: "sicilian",
    name: { fa: "سیسیلی", en: "Sicilian" },
    variants: [
      { key: "no_starter", name: { fa: "بدون استارتر", en: "No Starter" }, pct: { water: 70, yeast: 1, malt: 2, salt: 2, oil: 1, starter: 0 } },
      { key: "with_starter", name: { fa: "با استارتر", en: "With Starter" }, pct: { water: 67, yeast: 0.5, malt: 2, salt: 2, oil: 1, starter: 20 } },
    ],
  },
  {
    key: "master",
    name: { fa: "مستر", en: "Master" },
    variants: [
      { key: "no_starter", name: { fa: "بدون استارتر", en: "No Starter" }, pct: { water: 64, yeast: 1, malt: 2, salt: 2, oil: 1, starter: 0 } },
      { key: "with_starter", name: { fa: "با استارتر", en: "With Starter" }, pct: { water: 64, yeast: 0.5, malt: 2, salt: 2, oil: 1, starter: 20 } },
    ],
  },
  {
    key: "romana",
    name: { fa: "رومانا", en: "Romana" },
    variants: [
      { key: "classic", name: { fa: "کلاسیک", en: "Classic" }, pct: { water: 66, yeast: 0.2, malt: 2, salt: 3, oil: 0, starter: 5 } },
    ],
  },
  {
    key: "chicago_deep_dish",
    name: { fa: "شیکاگو دیپ دیش", en: "Chicago Deep Dish" },
    variants: [
      { key: "classic", name: { fa: "کلاسیک", en: "Classic" }, pct: { water: 60, yeast: 1, malt: 2, salt: 2, oil: 0, starter: 4 } },
    ],
  },
  {
    key: "cracker_thin",
    name: { fa: "کراکر نازک", en: "Cracker Thin" },
    variants: [
      { key: "classic", name: { fa: "کلاسیک", en: "Classic" }, pct: { water: 62, yeast: 0.5, malt: 2, salt: 2, oil: 0, starter: 20 } },
    ],
  },
  {
    key: "grilling",
    name: { fa: "گریل", en: "Grilling" },
    variants: [
      { key: "classic", name: { fa: "کلاسیک", en: "Classic" }, pct: { water: 65, yeast: 0.3, malt: 2, salt: 2, oil: 0, starter: 0 } },
    ],
  },
  {
    key: "khorasan",
    name: { fa: "خوراسان", en: "Khorasan" },
    variants: [
      { key: "classic", name: { fa: "کلاسیک", en: "Classic" }, pct: { water: 60, yeast: 3, malt: 0, salt: 3, oil: 0, starter: 20 } },
    ],
  },
  {
    key: "multigrain",
    name: { fa: "چنددانه", en: "Multigrain" },
    variants: [
      { key: "classic", name: { fa: "کلاسیک", en: "Classic" }, pct: { water: 66, yeast: 0.5, malt: 2, salt: 3, oil: 1, starter: 5 } },
    ],
  },
];

export interface PastaPreset {
  key: string;
  name: BilingualName;
  /** ratios to flour — flour itself is implicitly 1 */
  ratios: Record<string, number>;
  /** UX1 — optional related recipe family slug (RecipeJump card); unset = hidden */
  recipeSlug?: string;
}

export const PASTA_DOUGHS: PastaPreset[] = [
  { key: "fresh_egg", name: { fa: "تخم‌مرغی تازه", en: "Fresh Egg" }, ratios: { egg: 0.56, salt: 0.01 } },
  { key: "semolina", name: { fa: "سمولینا", en: "Semolina" }, ratios: { water: 0.5, salt: 0.01 } },
  { key: "spinach", name: { fa: "اسفناجی", en: "Spinach" }, ratios: { egg: 0.56, spinach: 0.33, salt: 0.01 } },
  { key: "whole_wheat", name: { fa: "گندم کامل", en: "Whole Wheat" }, ratios: { egg: 0.56, water: 0.03, oil: 0.01, salt: 0.015 } },
  { key: "mixed", name: { fa: "مخلوط", en: "Mixed" }, ratios: { egg: 0.56, semolina: 0.2, salt: 0.01 } },
  { key: "durum_hybrid", name: { fa: "دوروم هیبرید", en: "Durum Hybrid" }, ratios: { egg: 0.56, water: 0.05, semolina: 0.6, salt: 0.01 } },
  { key: "beet", name: { fa: "چغندری", en: "Beet" }, ratios: { egg: 0.56, beet: 0.25, salt: 0.01, oil: 0.005 } },
  { key: "squid_ink", name: { fa: "جوهر مرکب", en: "Squid Ink" }, ratios: { egg: 0.56, ink: 0.05, salt: 0.01 } },
  { key: "saffron", name: { fa: "زعفرانی", en: "Saffron" }, ratios: { egg: 0.56, water: 0.05, saffron: 0.002, salt: 0.01 } },
  { key: "herb", name: { fa: "سبزی معطر", en: "Herb" }, ratios: { egg: 0.56, herb: 0.2, salt: 0.01, oil: 0.005 } },
  { key: "water_based", name: { fa: "آبی (وگان)", en: "Water-based" }, ratios: { water: 0.35, oil: 0.02, salt: 0.015 } },
];

/** Bilingual ingredient labels (pizza + pasta share the namespace). */
export const INGREDIENT_LABELS: Record<string, BilingualName> = {
  flour: { fa: "آرد", en: "Flour" },
  water: { fa: "آب", en: "Water" },
  yeast: { fa: "مخمر", en: "Yeast" },
  salt: { fa: "نمک", en: "Salt" },
  oil: { fa: "روغن", en: "Oil" },
  malt: { fa: "مالت", en: "Malt" },
  starter: { fa: "استارتر", en: "Starter" },
  egg: { fa: "تخم‌مرغ", en: "Egg" },
  spinach: { fa: "اسفناج", en: "Spinach" },
  semolina: { fa: "سمولینا", en: "Semolina" },
  beet: { fa: "پوره چغندر", en: "Beet purée" },
  ink: { fa: "جوهر ماهی مرکب", en: "Squid ink" },
  saffron: { fa: "زعفران", en: "Saffron" },
  herb: { fa: "سبزی معطر", en: "Herb" },
};

/** Bilingual label lookup (falls back to the raw key). */
export function ingredientLabel(key: string): BilingualName {
  return INGREDIENT_LABELS[key] ?? { fa: key, en: key };
}

/* ------------------------------------------------------------------ */
/* S1 — generic formula rows (the ONE preset→rows conversion)          */
/* ------------------------------------------------------------------ */

/** One baker's-% formula row. `isFlour` marks flour rows (default: key === "flour"). */
export interface PizzaFormulaRow {
  key: string;
  pct: number;
  isFlour?: boolean;
  /** bilingual display name when known (DB rows / label registry) */
  nameFa?: string;
  nameEn?: string;
}

/**
 * S1 — a preset variant as generic rows (flour first, then the 6 classic keys,
 * in the FORMULA panel's historic order). THE single conversion: calcPizza and
 * the resolver both consume this, so a preset can never drift from the rows
 * the tools display.
 */
export function pizzaPresetRows(variant: PizzaVariantPreset): PizzaFormulaRow[] {
  return [
    { key: "flour", pct: 100, isFlour: true },
    { key: "water", pct: variant.pct.water },
    { key: "yeast", pct: variant.pct.yeast },
    { key: "malt", pct: variant.pct.malt },
    { key: "salt", pct: variant.pct.salt },
    { key: "oil", pct: variant.pct.oil },
    { key: "starter", pct: variant.pct.starter },
  ];
}
