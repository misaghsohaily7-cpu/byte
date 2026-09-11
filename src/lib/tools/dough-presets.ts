/**
 * T3 — dough presets for the BYTE tools calculators (pure data, no DB).
 * Ported from the proven WP shortcodes; percentages are BAKER'S % for pizza
 * (flour = 100) and flour RATIOS for pasta (flour = 1). All bilingual names.
 */

export interface BilingualName {
  fa: string;
  en: string;
}

export interface PizzaPreset {
  key: string;
  name: BilingualName;
  /** baker's % — flour is implicitly 100 */
  water: number;
  yeast: number;
  malt: number;
  salt: number;
  oil: number;
  starter: number;
  /** optional related recipe family slug (retro "full recipe" button) */
  recipeSlug?: string;
}

export const PIZZA_DOUGHS: PizzaPreset[] = [
  { key: "chicago_deep_dish", name: { fa: "شیکاگو دیپ دیش", en: "Chicago Deep Dish" }, water: 60, yeast: 1, malt: 2, salt: 2, oil: 0, starter: 4 },
  { key: "cracker_thin", name: { fa: "کراکر نازک", en: "Cracker Thin" }, water: 62, yeast: 0.5, malt: 2, salt: 2, oil: 0, starter: 20 },
  { key: "grilling", name: { fa: "گریل", en: "Grilling" }, water: 65, yeast: 0.3, malt: 2, salt: 2, oil: 0, starter: 0 },
  { key: "khorasan", name: { fa: "خوراسان", en: "Khorasan" }, water: 60, yeast: 3, malt: 0, salt: 3, oil: 0, starter: 20 },
  { key: "master_no", name: { fa: "مستر بدون استارتر", en: "Master (no starter)" }, water: 64, yeast: 1, malt: 2, salt: 2, oil: 1, starter: 0 },
  { key: "master_yes", name: { fa: "مستر با استارتر", en: "Master (starter)" }, water: 64, yeast: 0.5, malt: 2, salt: 2, oil: 1, starter: 20 },
  { key: "multigrain", name: { fa: "چنددانه", en: "Multigrain" }, water: 66, yeast: 0.5, malt: 2, salt: 3, oil: 1, starter: 5 },
  { key: "napoletana", name: { fa: "ناپولیتانا", en: "Napoletana" }, water: 62, yeast: 0.5, malt: 2, salt: 2, oil: 0, starter: 20, recipeSlug: "napoletana-pizza" },
  { key: "romana", name: { fa: "رومانا", en: "Romana" }, water: 66, yeast: 0.2, malt: 2, salt: 3, oil: 0, starter: 5 },
  { key: "sicilian_no", name: { fa: "سیسیلی بدون استارتر", en: "Sicilian (no starter)" }, water: 70, yeast: 1, malt: 2, salt: 2, oil: 1, starter: 0 },
  { key: "sicilian_yes", name: { fa: "سیسیلی با استارتر", en: "Sicilian (starter)" }, water: 67, yeast: 0.5, malt: 2, salt: 2, oil: 1, starter: 20 },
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
 * S1 — a preset as generic rows (flour first, then the 6 classic keys, in
 * the FORMULA panel's historic order). THE single conversion: calcPizza and
 * the S1 resolver both consume this, so a preset can never drift from the
 * rows the tools display.
 */
export function pizzaPresetRows(preset: PizzaPreset): PizzaFormulaRow[] {
  return [
    { key: "flour", pct: 100, isFlour: true },
    { key: "water", pct: preset.water },
    { key: "yeast", pct: preset.yeast },
    { key: "malt", pct: preset.malt },
    { key: "salt", pct: preset.salt },
    { key: "oil", pct: preset.oil },
    { key: "starter", pct: preset.starter },
  ];
}
