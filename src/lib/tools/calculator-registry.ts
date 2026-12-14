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

export type CalculatorMathKind = "bakers" | "flour-ratio" | "brew-ratio" | "starter-feed" | "pan-size" | "schedule-planner" | "brine-percent" | "yeast-conversion" | "hydration-adjuster" | "oven-temperature" | "dough-temperature" | "ice-water" | "nutrition-serving" | "ingredient-serving" | "coffee-timer" | "syrup-dilution" | "unit-converter" | "ingredient-yield" | "beverage-batch" | "coffee-extraction" | "nutrition-from-ingredients";
export type CalculatorStatus = "live" | "soon";
export type CalculatorCategoryKey = "dough" | "measurements" | "cooking" | "coffee" | "drinks" | "nutrition" | "professional";
export type CalculatorCollectionKey = "dough" | "coffee" | "recipe-math";

export const CALCULATOR_CATEGORIES: Array<{ key: CalculatorCategoryKey; labelFa: string; labelEn: string }> = [
  { key: "dough", labelFa: "نان و خمیر", labelEn: "Bread & dough" },
  { key: "measurements", labelFa: "اندازه‌گیری و مقدار", labelEn: "Measurements & quantities" },
  { key: "cooking", labelFa: "آشپزی و برنامه‌ریزی", labelEn: "Cooking & planning" },
  { key: "coffee", labelFa: "قهوه", labelEn: "Coffee" },
  { key: "drinks", labelFa: "نوشیدنی", labelEn: "Drinks" },
  { key: "nutrition", labelFa: "تغذیه", labelEn: "Nutrition" },
  { key: "professional", labelFa: "حرفه‌ای", labelEn: "Professional" },
];

const CALCULATOR_CATEGORY_BY_SLUG: Record<string, CalculatorCategoryKey> = {
  "pizza-dough": "dough", "pasta-dough": "dough", "bread-scaler": "dough", "starter-feed": "dough",
  "yeast-conversion": "dough", "hydration-adjuster": "dough", "dough-temperature": "dough", "ice-water": "dough",
  "pan-size": "measurements", "ingredients-per-serving": "measurements", "ingredient-unit-converter": "measurements", "ingredient-yield": "measurements",
  "recipe-schedule": "cooking", "brine-percent": "cooking", "oven-temperature": "cooking",
  "coffee-ratio": "coffee", "coffee-brew-timer": "coffee", "coffee-extraction": "coffee",
  "syrup-dilution": "drinks", "beverage-batch": "drinks", "nutrition-per-serving": "nutrition", "nutrition-from-ingredients": "nutrition",
};

const COLLECTION_SLUGS: Record<CalculatorCollectionKey, string[]> = {
  dough: ["pizza-dough", "bread-scaler", "pasta-dough"],
  coffee: ["coffee-ratio", "coffee-brew-timer", "coffee-extraction"],
  "recipe-math": ["ingredients-per-serving", "nutrition-from-ingredients", "nutrition-per-serving"],
};

export function getCalculatorCategoryKey(def: Pick<CalculatorDefinition, "slug">): CalculatorCategoryKey {
  return CALCULATOR_CATEGORY_BY_SLUG[def.slug] ?? "cooking";
}

export function getCalculatorCollection(def: Pick<CalculatorDefinition, "slug">): { key: CalculatorCollectionKey; slugs: string[] } | null {
  for (const [key, slugs] of Object.entries(COLLECTION_SLUGS) as [CalculatorCollectionKey, string[]][]) {
    if (slugs.includes(def.slug)) return { key, slugs };
  }
  return null;
}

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
  /** Standalone calculator with its own math controls and no recipe query. */
  | { shape: "standalone" }
  /** Public recipe timings for a backward schedule from serving time. */
  | { shape: "schedule-recipes" }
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
  icon: "pizza" | "wheat" | "droplets" | "scale" | "layers" | "calculator" | "thermometer" | "snowflake" | "nutrition" | "servings" | "timer" | "syrup";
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
    descFa: "درصد نانوایی خمیر پیتزا به گرم؛ ۹ نوع خمیر با نسخه‌های آماده، تبدیل گرم/اونس و برگهٔ چاپی.",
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
    nameFa: "تغذیهٔ استارتر خمیرترش",
    nameEn: "Starter Feed Ratio",
    descFa: "وزن کل مخلوط را وارد کنید و مقدار استارتر، آرد و آب را با نسبت‌های رایج وزنی حساب کنید. زمان آماده‌شدن به دما و وضعیت استارتر بستگی دارد.",
    descEn: "Enter the total feed weight and calculate seed starter, flour, and water using common weight ratios. Readiness depends on temperature and starter health.",
    vertical: "bakery",
    icon: "layers",
    mathKind: "starter-feed",
    selection: { shape: "standalone" },
    inputs: [INPUT("weight", "وزن کل مخلوط", "Total feed weight", "weight", 30, 10000, 300)],
    unitsToggle: true,
    factor: false,
    recipeJump: "none",
    status: "live",
    metaEn: "BYTE Starter Feed Ratio",
  },
  {
    id: "PAN.SIZE",
    slug: "pan-size",
    nameFa: "تبدیل اندازهٔ قالب",
    nameEn: "Pan Size Converter",
    descFa: "مساحت کف قالب‌های گرد، مربع یا مستطیل را مقایسه کنید و ضریب تقریبی مواد را با فرض عمق یکسان بگیرید. زمان پخت قابل پیش‌بینی نیست.",
    descEn: "Compare round, square, and rectangular pan base areas for an approximate ingredient factor at equal depth. It does not predict baking time.",
    vertical: "pastry",
    icon: "scale",
    mathKind: "pan-size",
    selection: { shape: "standalone" },
    inputs: [],
    unitsToggle: false,
    factor: false,
    recipeJump: "none",
    status: "live",
    metaEn: "BYTE Pan Size Converter",
  },
  {
    id: "RECIPE.SCHEDULE",
    slug: "recipe-schedule",
    nameFa: "برنامه‌ریز زمان دستور",
    nameEn: "Recipe Schedule Planner",
    descFa: "ساعت سرو را تعیین کنید تا برنامهٔ تقریبی آماده‌سازی، تخمیر، پخت و استراحت از همان زمان به عقب چیده شود.",
    descEn: "Set a serving time to build an estimated prep, fermentation, cooking, and resting timeline backwards from it.",
    vertical: "cooking",
    icon: "calculator",
    mathKind: "schedule-planner",
    selection: { shape: "schedule-recipes" },
    inputs: [],
    unitsToggle: false,
    factor: false,
    recipeJump: "none",
    status: "live",
    metaEn: "BYTE Recipe Schedule Planner",
  },
  {
    id: "BRINE.PCT",
    slug: "brine-percent",
    nameFa: "محاسبه‌گر نمک تخمیر",
    nameEn: "Fermentation Salt Calculator",
    descFa: "با درصد مشخص‌شده در دستور آزموده، وزن نمک را بر پایهٔ آب، سبزی یا مجموع آن‌ها حساب کنید.",
    descEn: "Calculate salt weight from a tested recipe’s percentage, based on water, produce, or their combined weight.",
    vertical: "cooking",
    icon: "droplets",
    mathKind: "brine-percent",
    selection: { shape: "standalone" },
    inputs: [],
    unitsToggle: false,
    factor: false,
    recipeJump: "none",
    status: "live",
    metaEn: "BYTE Fermentation Brine Calculator",
  },
  {
    id: "YEAST.CONVERT",
    slug: "yeast-conversion",
    nameFa: "تبدیل نوع مخمر",
    nameEn: "Yeast Converter",
    descFa: "مقدار وزنی مخمر تازه، خشک فعال و فوری را با نسبت مرجع خانگی یا حرفه‌ای تبدیل کنید.",
    descEn: "Convert fresh, active dry, and instant yeast by weight using a home or professional reference ratio.",
    vertical: "bakery",
    icon: "wheat",
    mathKind: "yeast-conversion",
    selection: { shape: "standalone" },
    inputs: [],
    unitsToggle: false,
    factor: false,
    recipeJump: "none",
    status: "live",
    metaEn: "BYTE Yeast Converter",
  },
  {
    id: "DOUGH.HYDRATION",
    slug: "hydration-adjuster",
    nameFa: "تنظیم هیدراتاسیون خمیر",
    nameEn: "Dough Hydration Adjuster",
    descFa: "با وزن کل آرد، مایع فعلی و درصد هدف، مقدار مایع لازم برای رسیدن به رطوبت (هیدراتاسیون) دلخواه را حساب کنید.",
    descEn: "Use total flour, current formula liquid, and a target hydration to calculate the liquid adjustment needed.",
    vertical: "bakery",
    icon: "droplets",
    mathKind: "hydration-adjuster",
    selection: { shape: "standalone" },
    inputs: [],
    unitsToggle: false,
    factor: false,
    recipeJump: "none",
    status: "live",
    metaEn: "BYTE Dough Hydration Adjuster",
  },
  {
    id: "OVEN.TEMP",
    slug: "oven-temperature",
    nameFa: "تبدیل دمای فر",
    nameEn: "Oven Temperature Converter",
    descFa: "درجهٔ فر را دقیق بین سانتی‌گراد و فارنهایت تبدیل کنید؛ تبدیل گازمارک در این ابزار نیست چون معادل‌هایش تقریبی‌اند.",
    descEn: "Convert oven settings exactly between Celsius and Fahrenheit. Gas marks are omitted because their equivalents are approximate.",
    vertical: "cooking",
    icon: "thermometer",
    mathKind: "oven-temperature",
    selection: { shape: "standalone" },
    inputs: [],
    unitsToggle: false,
    factor: false,
    recipeJump: "none",
    status: "live",
    metaEn: "BYTE Oven Temperature Converter",
  },
  {
    id: "DOUGH.TEMP",
    slug: "dough-temperature",
    nameFa: "دمای هدف خمیر نان",
    nameEn: "Desired Dough Temperature",
    descFa: "دمای آب را برای رسیدن خمیر به دمای هدف حساب کنید؛ دمای اتاق، آرد، اصطکاک همزن و پیش‌خمیر را در نظر بگیرید.",
    descEn: "Calculate the water temperature for a target dough temperature using room, flour, mixer friction, and optional preferment temperatures.",
    vertical: "bakery",
    icon: "thermometer",
    mathKind: "dough-temperature",
    selection: { shape: "standalone" },
    inputs: [],
    unitsToggle: false,
    factor: false,
    recipeJump: "none",
    status: "live",
    metaEn: "BYTE Desired Dough Temperature Calculator",
  },
  {
    id: "ICE.WATER",
    slug: "ice-water",
    nameFa: "محاسبهٔ آب و یخ خمیر",
    nameEn: "Dough Ice-Water Calculator",
    descFa: "برای رسیدن به دمای آب هدف، مقدار یخ خردشده و آب شیر را از وزن کل آب دستور حساب کنید.",
    descEn: "Calculate how much crushed ice and tap water to combine to reach a target dough-water temperature.",
    vertical: "bakery",
    icon: "snowflake",
    mathKind: "ice-water",
    selection: { shape: "standalone" },
    inputs: [],
    unitsToggle: false,
    factor: false,
    recipeJump: "none",
    status: "live",
    metaEn: "BYTE Dough Ice-Water Calculator",
  },
  {
    id: "NUTRITION.SERVING",
    slug: "nutrition-per-serving",
    nameFa: "محاسبهٔ ارزش غذایی هر پرس",
    nameEn: "Nutrition per Serving",
    descFa: "مقادیر کل یک دستور یا وعدهٔ آماده را بر تعداد پرس تقسیم کنید؛ مقادیر نامشخص را خالی بگذارید.",
    descEn: "Divide known batch nutrition totals by servings; leave any unknown nutrient blank.",
    vertical: "health",
    icon: "nutrition",
    mathKind: "nutrition-serving",
    selection: { shape: "standalone" },
    inputs: [],
    unitsToggle: false,
    factor: false,
    recipeJump: "none",
    status: "live",
    metaEn: "BYTE Nutrition per Serving Calculator",
  },
  {
    id: "INGREDIENT.SERVING",
    slug: "ingredients-per-serving",
    nameFa: "محاسبهٔ مواد بر اساس تعداد پرس",
    nameEn: "Ingredient Serving Scaler",
    descFa: "وزن یا حجم موادِ دستور را از تعداد پرس فعلی به تعداد دلخواه مقیاس کنید.",
    descEn: "Scale recipe ingredient amounts from the original serving count to your desired servings.",
    vertical: "cooking",
    icon: "servings",
    mathKind: "ingredient-serving",
    selection: { shape: "standalone" },
    inputs: [],
    unitsToggle: false,
    factor: false,
    recipeJump: "none",
    status: "live",
    metaEn: "BYTE Ingredient Serving Scaler",
  },
  {
    id: "COFFEE.TIMER",
    slug: "coffee-brew-timer",
    nameFa: "تایمر دم‌آوری قهوه",
    nameEn: "Coffee Brew Timer",
    descFa: "برای V60 و فرنچ‌پرس، زمان و گام‌های دم‌آوری را روی یک تایمر مرحله‌ای دنبال کنید.",
    descEn: "Follow a guided, step-by-step brew timer for V60 pour-over and French press.",
    vertical: "coffee",
    icon: "timer",
    mathKind: "coffee-timer",
    selection: { shape: "standalone" },
    inputs: [],
    unitsToggle: false,
    factor: false,
    recipeJump: "none",
    status: "live",
    metaEn: "BYTE Coffee Brew Timer",
  },
  {
    id: "DRINK.SYRUP",
    slug: "syrup-dilution",
    nameFa: "محاسبهٔ شربت و رقیق‌سازی نوشیدنی",
    nameEn: "Syrup & Beverage Dilution Calculator",
    descFa: "شربت ساده را بر اساس بریکس بسازید یا مقدار آب لازم برای رقیق‌کردن کنسانتره را حساب کنید.",
    descEn: "Plan a simple syrup by Brix or calculate water needed to dilute a beverage concentrate.",
    vertical: "drinks",
    icon: "syrup",
    mathKind: "syrup-dilution",
    selection: { shape: "standalone" },
    inputs: [],
    unitsToggle: false,
    factor: false,
    recipeJump: "none",
    status: "live",
    metaEn: "BYTE Syrup and Beverage Dilution Calculator",
  },
  {
    id: "UNIT.CONVERT",
    slug: "ingredient-unit-converter",
    nameFa: "تبدیل واحد مواد",
    nameEn: "Ingredient Unit Converter",
    descFa: "گرم، حجم، قاشق و پیمانه را تبدیل کنید؛ تبدیل وزن به حجم فقط وقتی نمایش داده می‌شود که دادهٔ معتبر همان ماده موجود باشد.",
    descEn: "Convert mass, volume, spoons, and cups. Mass-to-volume results appear only when curated data for the selected ingredient is available.",
    vertical: "cooking",
    icon: "scale",
    mathKind: "unit-converter",
    selection: { shape: "standalone" },
    inputs: [], unitsToggle: false, factor: false, recipeJump: "none", status: "live",
    metaEn: "BYTE Ingredient Unit Converter",
  },
  {
    id: "ING.YIELD",
    slug: "ingredient-yield",
    nameFa: "محاسبه‌گر بازده مواد",
    nameEn: "Ingredient Yield Calculator",
    descFa: "افتِ واردشده توسط خودتان یا وزن نهایی آماده‌سازی را به بازده قابل‌استفاده تبدیل کنید؛ ابزار برای مواد درصد ثابت فرض نمی‌کند.",
    descEn: "Calculate usable yield from your own loss estimate or final prepared weight. No universal ingredient loss is assumed.",
    vertical: "cooking",
    icon: "scale",
    mathKind: "ingredient-yield",
    selection: { shape: "standalone" },
    inputs: [], unitsToggle: false, factor: false, recipeJump: "none", status: "live",
    metaEn: "BYTE Ingredient Yield Calculator",
  },
  {
    id: "DRINK.BATCH",
    slug: "beverage-batch",
    nameFa: "مقیاس‌گر نوشیدنی",
    nameEn: "Beverage Batch Scaler",
    descFa: "مقدارهای یک دستور نوشیدنی را بر اساس تعداد پرس هدف مقیاس کنید؛ واحدهای واردشده حفظ می‌شوند.",
    descEn: "Scale a beverage formula to a target serving count while preserving each entered unit.",
    vertical: "drinks",
    icon: "servings",
    mathKind: "beverage-batch",
    selection: { shape: "standalone" },
    inputs: [], unitsToggle: false, factor: false, recipeJump: "none", status: "live",
    metaEn: "BYTE Beverage Batch Scaler",
  },
  {
    id: "COFFEE.EXTRACTION",
    slug: "coffee-extraction",
    nameFa: "محاسبهٔ عصاره‌گیری قهوه",
    nameEn: "Coffee Extraction Calculator",
    descFa: "با وزن قهوهٔ خشک، نوشیدنی خروجی و TDS اندازه‌گیری‌شده، بازده عصاره‌گیری تقریبی را حساب کنید.",
    descEn: "Estimate coffee extraction yield from dry dose, brewed beverage mass, and measured TDS.",
    vertical: "coffee",
    icon: "droplets",
    mathKind: "coffee-extraction",
    selection: { shape: "standalone" },
    inputs: [], unitsToggle: false, factor: false, recipeJump: "none", status: "live",
    metaEn: "BYTE Coffee Extraction Calculator",
  },
  {
    id: "NUTRITION.INGREDIENTS",
    slug: "nutrition-from-ingredients",
    nameFa: "ارزش غذایی از روی مواد",
    nameEn: "Ingredient-Based Nutrition",
    descFa: "مواد و مقدارشان را وارد کنید یا یک نسخهٔ قابل‌دسترسی را انتخاب کنید؛ داده‌های ناقص جداگانه مشخص می‌شوند.",
    descEn: "Enter ingredients and amounts or select an accessible recipe variation. Missing nutrition data is clearly disclosed.",
    vertical: "health",
    icon: "nutrition",
    mathKind: "nutrition-from-ingredients",
    selection: { shape: "standalone" },
    inputs: [], unitsToggle: false, factor: false, recipeJump: "none", status: "live",
    metaEn: "BYTE Ingredient-Based Nutrition Calculator",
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

/**
 * Trim, deduplicate (preserving order), and cap related tool slug lists
 * before persisting to Prisma Json columns.
 */
export function sanitizeRelatedToolIds(
  values: readonly string[] | undefined,
  max = 50,
): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    if (typeof raw !== "string") continue;
    const slug = raw.trim();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push(slug);
    if (out.length >= max) break;
  }
  return out;
}
