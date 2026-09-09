/**
 * UNITS (unified quantity model) — the measurement registry for formula
 * rows. CLIENT-SAFE (no server imports): used by the Bread Builder
 * MEASURE.SYS UI, the admin repositories and the API zod schemas.
 *
 * `toGrams` converts a quantity to grams on a WATER BASIS for the live
 * receipt math (1 ml ≈ 1 g, 1 tsp ≈ 5 g, 1 tbsp ≈ 15 g, 1 cup ≈ 240 g).
 * `null` = not mass-convertible (counts, percentages, ratio parts) —
 * such rows fall back to their raw value in the baker's-% projection.
 */

export type UnitKind = "mass" | "volume" | "count" | "ratio";

export interface UnitDef {
  /** Persian label */
  fa: string;
  /** English label */
  en: string;
  kind: UnitKind;
  /** grams per 1 unit on a water basis; null when not mass-convertible */
  toGrams: number | null;
}

export const UNITS = {
  g: { fa: "گرم", en: "gram", kind: "mass", toGrams: 1 },
  kg: { fa: "کیلوگرم", en: "kilogram", kind: "mass", toGrams: 1000 },
  ml: { fa: "میلی‌لیتر", en: "milliliter", kind: "volume", toGrams: 1 },
  l: { fa: "لیتر", en: "liter", kind: "volume", toGrams: 1000 },
  tsp: { fa: "قاشق چای‌خوری", en: "teaspoon", kind: "volume", toGrams: 5 },
  tbsp: { fa: "قاشق غذاخوری", en: "tablespoon", kind: "volume", toGrams: 15 },
  cup: { fa: "پیمانه", en: "cup", kind: "volume", toGrams: 240 },
  piece: { fa: "عدد", en: "piece", kind: "count", toGrams: null },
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

/** Grams per unit — null-safe lookup (unknown keys fall back to gram). */
export function toGramsPer(unit: string): number | null {
  return isUnitKey(unit) ? UNITS[unit].toGrams : UNITS.g.toGrams;
}

/** Quantity → grams for the receipt math (raw value when not convertible). */
export function quantityToGrams(value: number, unit: string): number {
  const per = toGramsPer(unit);
  return per === null ? value : value * per;
}

/**
 * Default measure mode for a NEW variation, by recipe vertical:
 * bakery/pastry → bakers · cooking/health → standard · coffee/cold-bar → ratio.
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
    case "cold-bar":
      return "ratio";
    default:
      return "bakers";
  }
}
