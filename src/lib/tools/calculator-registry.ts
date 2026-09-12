/**
 * BYTE — CALCULATOR REGISTRY (MEGA P3). The single source of truth for
 * every BYTE LAB calculator: the /tools hub renders its cards from
 * CALCULATORS, /tools/[slug] resolves its page from it, and the shared
 * engine (src/components/retro/calculator-engine.tsx) renders each live
 * entry from its definition. The old lab-modules.json is GONE — this file
 * is the contract.
 *
 * CONTRACT — adding a calculator is:
 *   1. ONE entry here (id/slug/names/desc/vertical/icon/mathKind/selection/
 *      inputs/jumps/status). Hub card + route + metadata appear automatically.
 *   2. If `status: "soon"` — stop. The hub renders a disabled chip and the
 *      route 404s until it flips to "live".
 *   3. If selection.shape needs DB rows ("family-variant" or "db-families"),
 *      the server payload is built in src/lib/tools/calc-payload.ts — the
 *      ONE place allowed to touch @/data for calculators. Static kinds
 *      ("flat") resolve their lists from the pure preset modules directly.
 *   4. Math lives in the pinned pure libs (dough-math / coffee-math /
 *      bread-scaler-math); the engine only DISPATCHES via engine-math.ts.
 *      Never reimplement a formula in a component.
 *
 * Client-safe: no Prisma, no @/data, no server APIs (the hub imports it).
 */

import { DOUGH_FAMILY_MAP } from "./dough-source";

export type CalculatorMathKind = "bakers" | "flour-ratio" | "brew-ratio";
export type CalculatorStatus = "live" | "soon";

/** Flat preset sources the engine can resolve with no server payload. */
export type FlatSource = "pasta" | "brew";

export type CalculatorSelection =
  /**
   * Two-stage family → variant select (pizza). Families come from
   * PIZZA_FAMILIES; `familyMap` binds a family to a live recipe whose
   * baker's-mode variations REPLACE its preset variants (DB wins entirely).
   */
  | { shape: "family-variant"; familyMap: Record<string, string | null> }
  /**
   * Recipe → variation select fed from the DB at render (bread scaler):
   * every published, approval-gated recipe in `verticalFilter` with at
   * least one baker's-mode variation with a usable flour row.
   */
  | { shape: "db-families"; verticalFilter: string }
  /** Single static select from a preset table. */
  | { shape: "flat"; flat: FlatSource };

export interface CalculatorInput {
  /** state key the engine binds the draft to */
  key: string;
  labelFa: string;
  labelEn: string;
  /** commit-time clamp window, in BASE (metric) units */
  min: number;
  max: number;
  /** first input = whole numbers (counts); second = decimals (weights) */
  kind: "count" | "weight";
  defaultValue: number;
}

export interface CalculatorDefinition {
  /** mono window-chrome id shown on the hub card, e.g. "PIZZA.CALC" */
  id: string;
  /** URL segment under /tools/ — unique */
  slug: string;
  nameFa: string;
  nameEn: string;
  descFa: string;
  descEn: string;
  /** vertical id (registry chip on the hub card) */
  vertical: string;
  /** icon key resolved against the engine/hub ICONS map */
  icon: "pizza" | "wheat" | "droplets" | "scale" | "layers" | "calculator";
  mathKind: CalculatorMathKind;
  selection: CalculatorSelection;
  inputs: CalculatorInput[];
  /** coffee-style two-button input-direction toggle */
  directionToggle?: boolean;
  /** g ↔ oz toggle converting the weight inputs (true for all live tools) */
  unitsToggle: boolean;
  /** shared ScaleMultiplier (UX1) under the total read-out */
  factor: boolean;
  /**
   * RecipeJump card behavior:
   *  db-variant  — deep-link the selected DB variation (pizza, scaler)
   *  preset-slug — jump when the selected preset carries a recipeSlug (pasta, brew)
   *  none        — never render a jump
   */
  recipeJump: "db-variant" | "selected" | "preset-slug" | "none";
  status: CalculatorStatus;
  /** SEO metadata title suffix, e.g. "BYTE Pizza Dough Calculator" */
  metaEn: string;
}

const INPUT = (
  key: string,
  labelFa: string,
  labelEn: string,
  kind: CalculatorInput["kind"],
  min: number,
  max: number,
  defaultValue: number,
): CalculatorInput => ({ key, labelFa, labelEn, kind, min, max, defaultValue });

export const CALCULATORS: CalculatorDefinition[] = [
  {
    id: "PIZZA.CALC",
    slug: "pizza-dough",
    nameFa: "محاسبه‌گر خمیر پیتزا",
    nameEn: "Pizza Dough Calculator",
    descFa: "درصد نان‌وای خمیر پیتزا به گرم؛ ۹ خانواده با وریشن‌های زنده از دیتابیس، تبدیل گرم/اونس و رسید چاپی.",
    descEn: "Pizza baker's % to grams: 9 families with live database variations, g/oz conversion and a printable receipt.",
    vertical: "bakery",
    icon: "pizza",
    mathKind: "bakers",
    selection: { shape: "family-variant", familyMap: DOUGH_FAMILY_MAP },
    inputs: [
      INPUT("count", "تعداد پیتزا", "Pizza count", "count", 1, 100, 1),
      INPUT("weight", "وزن هر پیتزا", "Weight per pizza", "weight", 50, 1000, 250),
    ],
    unitsToggle: true,
    factor: true,
    recipeJump: "db-variant",
    status: "live",
    metaEn: "BYTE Pizza Dough Calculator",
  },
  {
    id: "PASTA.CALC",
    slug: "pasta-dough",
    nameFa: "محاسبه‌گر خمیر پاستا",
    nameEn: "Pasta Dough Calculator",
    descFa: "نسبت خمیر پاستا به گرم؛ ۱۱ نوع خمیر، محاسبه بر پایه‌ی نفر و رسید چاپی.",
    descEn: "Pasta dough ratios to grams: 11 dough types, per-serving math and a printable receipt.",
    vertical: "bakery",
    icon: "wheat",
    mathKind: "flour-ratio",
    selection: { shape: "flat", flat: "pasta" },
    inputs: [
      INPUT("servings", "تعداد نفر", "Servings", "count", 1, 100, 4),
      INPUT("flour", "آرد هر نفر", "Flour per serving", "weight", 50, 200, 100),
    ],
    unitsToggle: true,
    factor: true,
    recipeJump: "preset-slug",
    status: "live",
    metaEn: "BYTE Pasta Dough Calculator",
  },
  {
    id: "RATIO.LAB",
    slug: "coffee-ratio",
    nameFa: "نسبت قهوه",
    nameEn: "Coffee Ratio",
    descFa: "نسبت قهوه به آب برای ۷ روش دم‌آوری، با دما و زمان.",
    descEn: "Coffee-to-water ratios for 7 brew methods, with brew temp and time.",
    vertical: "coffee",
    icon: "droplets",
    mathKind: "brew-ratio",
    selection: { shape: "flat", flat: "brew" },
    inputs: [INPUT("amount", "مقدار قهوه یا آب", "Coffee or water amount", "weight", 0, 5000, 18)],
    directionToggle: true,
    unitsToggle: true,
    factor: true,
    recipeJump: "preset-slug",
    status: "live",
    metaEn: "BYTE Coffee Ratio Calculator",
  },
  {
    id: "BREAD.SCALE",
    slug: "bread-scaler",
    nameFa: "مقیاس‌گر نان",
    nameEn: "Bread Scaler",
    descFa: "هر دستور نان را به تعداد و وزن دلخواه مقیاس کنید — با درصد نان‌وا.",
    descEn: "Scale any bread recipe to your loaf count and weight, by baker's %.",
    vertical: "bakery",
    icon: "scale",
    mathKind: "bakers",
    selection: { shape: "db-families", verticalFilter: "bakery" },
    inputs: [
      INPUT("loaves", "تعداد قرص", "Loaf count", "count", 1, 50, 2),
      INPUT("weight", "وزن هر قرص", "Weight per loaf", "weight", 100, 2000, 500),
    ],
    unitsToggle: true,
    factor: true,
    recipeJump: "selected",
    status: "live",
    metaEn: "BYTE Bread Scaler",
  },
  {
    id: "STARTER.FEED",
    slug: "starter-feed",
    nameFa: "تغذیه‌ی مخمر طبیعی",
    nameEn: "Starter Feed Ratio",
    descFa: "نسبت تغذیه‌ی استارتر (مخمر/آرد/آب) برای هر وزن نهایی — به‌زودی.",
    descEn: "Starter feeding (levain/flour/water) ratios for any final weight — coming soon.",
    vertical: "bakery",
    icon: "layers",
    mathKind: "flour-ratio",
    selection: { shape: "flat", flat: "pasta" },
    inputs: [INPUT("weight", "وزن استارتر", "Starter weight", "weight", 10, 2000, 100)],
    unitsToggle: false,
    factor: false,
    recipeJump: "none",
    status: "soon",
    metaEn: "BYTE Starter Feed Ratio",
  },
  {
    id: "BRINE.PCT",
    slug: "brine-percent",
    nameFa: "درصد آب‌نمک تخمیر",
    nameEn: "Fermentation Brine",
    descFa: "درصد نمک آب‌نمک تخمیر برای هر حجم ظرف — به‌زودی.",
    descEn: "Salt percentage for fermentation brine at any vessel volume — coming soon.",
    vertical: "cooking",
    icon: "calculator",
    mathKind: "brew-ratio",
    selection: { shape: "flat", flat: "brew" },
    inputs: [INPUT("volume", "حجم آب", "Water volume", "weight", 100, 5000, 1000)],
    unitsToggle: false,
    factor: false,
    recipeJump: "none",
    status: "soon",
    metaEn: "BYTE Fermentation Brine Calculator",
  },
];

/** Registry lookup — undefined for unknown slugs (route renders 404). */
export function getCalculator(slug: string): CalculatorDefinition | undefined {
  return CALCULATORS.find((c) => c.slug === slug);
}

/** Slugs the /tools/[slug] route pre-renders (live entries only). */
export function liveCalculatorSlugs(): string[] {
  return CALCULATORS.filter((c) => c.status === "live").map((c) => c.slug);
}
