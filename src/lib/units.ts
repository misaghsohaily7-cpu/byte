/**
 * UNITS (unified quantity model) — the measurement registry for formula
 * rows. CLIENT-SAFE (no server imports): used by the Bread Builder
 * MEASURE.SYS UI, the admin repositories and the API zod schemas.
 *
 * Unit definitions keep exact same-dimension factors separate from
 * ingredient-dependent mass↔volume conversions. Never infer a food's
 * density from water: missing ingredient facts make a cross-dimension
 * conversion unavailable instead of returning a fabricated number.
 *
 * Culinary convention: BYTE cup = 240 ml, tsp = 5 ml, tbsp = 15 ml.
 * US customary cup/fl oz follow NIST conversion factors. These are unit
 * definitions; ingredient packing density remains separately curated.
 */

export type UnitKind = "mass" | "volume" | "count" | "ratio";

export interface UnitDef {
  /** Persian label */
  fa: string;
  /** English label */
  en: string;
  kind: UnitKind;
  /** grams per unit for mass units only; volume needs ingredient facts */
  toGrams: number | null;
  /** exact/conventional milliliters per unit for volume units */
  toMilliliters?: number;
}

export const UNITS = {
  mg: { fa: "میلی‌گرم", en: "milligram", kind: "mass", toGrams: 0.001 },
  g: { fa: "گرم", en: "gram", kind: "mass", toGrams: 1 },
  kg: { fa: "کیلوگرم", en: "kilogram", kind: "mass", toGrams: 1000 },
  oz: { fa: "اونس وزنی", en: "ounce (weight)", kind: "mass", toGrams: 28.349523125 },
  lb: { fa: "پوند", en: "pound", kind: "mass", toGrams: 453.59237 },
  ml: { fa: "میلی‌لیتر", en: "milliliter", kind: "volume", toGrams: null, toMilliliters: 1 },
  cl: { fa: "سانتی‌لیتر", en: "centiliter", kind: "volume", toGrams: null, toMilliliters: 10 },
  dl: { fa: "دسی‌لیتر", en: "deciliter", kind: "volume", toGrams: null, toMilliliters: 100 },
  l: { fa: "لیتر", en: "liter", kind: "volume", toGrams: null, toMilliliters: 1000 },
  tsp: { fa: "قاشق چای‌خوری", en: "teaspoon", kind: "volume", toGrams: null, toMilliliters: 5 },
  tbsp: { fa: "قاشق غذاخوری", en: "tablespoon", kind: "volume", toGrams: null, toMilliliters: 15 },
  cup: { fa: "پیمانهٔ بایت (۲۴۰ میلی‌لیتر)", en: "BYTE cup (240 ml)", kind: "volume", toGrams: null, toMilliliters: 240 },
  cup_us: { fa: "پیمانهٔ آمریکایی", en: "US customary cup", kind: "volume", toGrams: null, toMilliliters: 236.5882365 },
  cup_metric: { fa: "پیمانهٔ متریک", en: "metric cup", kind: "volume", toGrams: null, toMilliliters: 250 },
  fl_oz: { fa: "اونس مایع آمریکایی", en: "US fluid ounce", kind: "volume", toGrams: null, toMilliliters: 29.5735295625 },
  piece: { fa: "عدد", en: "piece", kind: "count", toGrams: null },
  slice: { fa: "برش", en: "slice", kind: "count", toGrams: null },
  pct: { fa: "درصد", en: "percent", kind: "ratio", toGrams: null },
  part: { fa: "پارت", en: "part", kind: "ratio", toGrams: null },
} as const satisfies Record<string, UnitDef>;

export type UnitKey = keyof typeof UNITS;
export type MeasureMode = "bakers" | "standard" | "ratio";

/** zod-friendly tuple of unit keys (routes: z.enum(UNIT_ENUM)). */
export const UNIT_ENUM = Object.keys(UNITS) as [UnitKey, ...UnitKey[]];

/** zod-friendly tuple of measure modes. */
export const MEASURE_MODE_ENUM = ["bakers", "standard", "ratio"] as const;

/** Stable list for selects — "part" is ratio-mode-only (locked, not offered). */
export const SELECTABLE_UNIT_KEYS = (Object.keys(UNITS) as UnitKey[]).filter(
  (k) => k !== "part",
);

export function isUnitKey(value: string): value is UnitKey {
  return value in UNITS;
}

/** Grams per unit for mass measures only; volume and count require food facts. */
export function toGramsPer(unit: string): number | null {
  return isUnitKey(unit) ? UNITS[unit].toGrams : null;
}

export type IngredientMeasureFacts = {
  densityGperMl?: number | null;
  /** grams in one BYTE cup (240 ml), from a curated food portion record */
  cupWeightG?: number | null;
  /** representative grams in one piece/slice; only set when well-defined */
  pieceWeightG?: number | null;
};

export type QuantityConversion = {
  amount: number;
  unit: UnitKey;
  /** True for cross-dimension conversions whose precision depends on food packing/density. */
  approximate: boolean;
};

export function unitKind(unit: string): UnitKind | null {
  return isUnitKey(unit) ? UNITS[unit].kind : null;
}

function massGramsPer(unit: UnitKey): number | null {
  const def = UNITS[unit];
  return def.kind === "mass" ? def.toGrams : null;
}

function volumeMillilitersPer(unit: UnitKey): number | null {
  const def = UNITS[unit];
  return def.kind === "volume" ? def.toMilliliters ?? null : null;
}

function effectiveDensity(facts: IngredientMeasureFacts): number | null {
  if (typeof facts.densityGperMl === "number" && Number.isFinite(facts.densityGperMl) && facts.densityGperMl > 0) {
    return facts.densityGperMl;
  }
  if (typeof facts.cupWeightG === "number" && Number.isFinite(facts.cupWeightG) && facts.cupWeightG > 0) {
    return facts.cupWeightG / 240;
  }
  return null;
}

function conversion(amount: number, unit: UnitKey, approximate: boolean): QuantityConversion | null {
  return Number.isFinite(amount) ? { amount, unit, approximate } : null;
}

/** Convert a quantity between registered units without inventing a density. */
export function convertQuantity(
  amount: number,
  fromUnit: string,
  toUnit: string,
  facts: IngredientMeasureFacts = {},
): QuantityConversion | null {
  if (!Number.isFinite(amount) || amount < 0 || !isUnitKey(fromUnit) || !isUnitKey(toUnit)) return null;
  if (fromUnit === toUnit) return conversion(amount, toUnit, false);

  const from = UNITS[fromUnit];
  const to = UNITS[toUnit];
  if (from.kind === to.kind) {
    const fromFactor = from.kind === "mass"
      ? massGramsPer(fromUnit)
      : from.kind === "volume"
        ? volumeMillilitersPer(fromUnit)
        : null;
    const toFactor = to.kind === "mass"
      ? massGramsPer(toUnit)
      : to.kind === "volume"
        ? volumeMillilitersPer(toUnit)
        : null;
    if (from.kind === "count" || from.kind === "ratio") return null;
    if (!fromFactor || !toFactor) return null;
    return conversion((amount * fromFactor) / toFactor, toUnit, false);
  }

  const density = effectiveDensity(facts);
  let grams: number | null = null;
  if (from.kind === "mass") {
    const factor = massGramsPer(fromUnit);
    grams = factor ? amount * factor : null;
  } else if (from.kind === "volume") {
    const ml = volumeMillilitersPer(fromUnit);
    const cupWeight = facts.cupWeightG;
    grams = fromUnit === "cup" && typeof cupWeight === "number" && Number.isFinite(cupWeight) && cupWeight > 0
      ? amount * cupWeight
      : ml !== null && density !== null ? amount * ml * density : null;
  } else if (from.kind === "count") {
    const pieceWeight = facts.pieceWeightG;
    grams = typeof pieceWeight === "number" && Number.isFinite(pieceWeight) && pieceWeight > 0
      ? amount * pieceWeight
      : null;
  }
  if (grams === null || !Number.isFinite(grams)) return null;

  if (to.kind === "mass") {
    const factor = massGramsPer(toUnit);
    return factor ? conversion(grams / factor, toUnit, true) : null;
  }
  if (to.kind === "volume") {
    const cupWeight = facts.cupWeightG;
    if (toUnit === "cup" && typeof cupWeight === "number" && Number.isFinite(cupWeight) && cupWeight > 0) {
      return conversion(grams / cupWeight, toUnit, true);
    }
    if (density === null) return null;
    const factor = volumeMillilitersPer(toUnit);
    return factor ? conversion(grams / density / factor, toUnit, true) : null;
  }
  if (to.kind === "count") {
    const pieceWeight = facts.pieceWeightG;
    return typeof pieceWeight === "number" && Number.isFinite(pieceWeight) && pieceWeight > 0
      ? conversion(grams / pieceWeight, toUnit, true)
      : null;
  }
  return null;
}

export function formatConvertedAmount(amount: number, unit: string): string {
  const decimals: Record<string, number> = {
    mg: 0, g: 3, kg: 5, oz: 3, lb: 4,
    ml: 3, cl: 3, dl: 3, l: 5, tsp: 3, tbsp: 3, cup: 3, cup_us: 3, cup_metric: 3, fl_oz: 3,
    piece: 2, slice: 2, pct: 2, part: 3,
  };
  const precision = decimals[unit] ?? 2;
  return Number.isFinite(amount)
    ? new Intl.NumberFormat("en-US", { useGrouping: false, maximumFractionDigits: precision }).format(amount)
    : "0";
}

/**
 * Default measure mode for a NEW variation, by recipe vertical:
 * bakery/pastry → bakers · cooking/health → standard · coffee/drinks → ratio.
 * Always overridable manually in MEASURE.SYS.
 */
export function defaultMeasureMode(verticalId: string): MeasureMode {
  switch (verticalId) {
    case "bakery":
    case "pastry":
      return "bakers";
    case "cooking":
    case "health":
      return "standard";
    case "coffee":
    case "drinks":
      return "ratio";
    default:
      return "bakers";
  }
}
