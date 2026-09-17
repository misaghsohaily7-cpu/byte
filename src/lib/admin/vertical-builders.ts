/**
 * R1/P3 — THE vertical → builder configuration matrix.
 *
 * One pure declarative table drives everything vertical-specific about
 * the recipe builder: the default measure mode, whether the formula is a
 * grouped baker's-% table (with the D2 filter chips) or flat rows, which
 * LIVE SUMMARY math the builder shows, and WHICH rich-content sections the
 * family editor renders for that vertical.
 *
 * Sections are the family-island repeater/panel kinds below the always-on
 * STEPS block. The editor HIDES (never unmounts) a section its vertical
 * doesn't list — state and stored data survive a vertical switch either
 * way. Unknown verticals fall back to the bakery row, mirroring
 * defaultMeasureMode()'s "bakers" fallback in src/lib/units.ts.
 */

import type { MeasureMode } from "@/lib/units";

export type BuilderSection =
  | "SCHEDULE"
  | "EQUIPMENT"
  | "NUTRITION"
  | "TIPS"
  | "FAQ"
  | "CARE"
  | "TROUBLESHOOT"
  | "TEMP_GUIDE"
  | "SUBSTITUTIONS"
  | "BREW_PARAMS"
  | "SERVE_PARAMS";

export type LiveSummaryKind = "bakery" | "weight" | "ratio";

export interface VerticalBuilderConfig {
  /** default measure mode for new variations of this vertical */
  mode: MeasureMode;
  /** grouped baker's-% table (true) vs flat unit/part rows (false) */
  groupTable: boolean;
  /** the D2 group filter chips ride the grouped table only */
  filterChips: boolean;
  /** which live math strip the builder footer renders */
  liveSummary: LiveSummaryKind;
  /** family-editor sections visible for this vertical (render order) */
  sections: BuilderSection[];
}

const BAKERY_SECTIONS: BuilderSection[] = [
  "SCHEDULE",
  "EQUIPMENT",
  "NUTRITION",
  "TIPS",
  "FAQ",
  "CARE",
  "TROUBLESHOOT",
  "TEMP_GUIDE",
];
const KITCHEN_SECTIONS: BuilderSection[] = [
  "EQUIPMENT",
  "NUTRITION",
  "TIPS",
  "FAQ",
  "CARE",
  "TROUBLESHOOT",
  "TEMP_GUIDE",
  "SUBSTITUTIONS",
];
const BAR_SECTIONS = (extra: BuilderSection): BuilderSection[] => [
  "EQUIPMENT",
  "TIPS",
  "FAQ",
  extra,
];

const CONFIGS: Record<string, VerticalBuilderConfig> = {
  bakery: { mode: "bakers", groupTable: true, filterChips: true, liveSummary: "bakery", sections: BAKERY_SECTIONS },
  pastry: { mode: "bakers", groupTable: true, filterChips: true, liveSummary: "bakery", sections: BAKERY_SECTIONS },
  cooking: { mode: "standard", groupTable: false, filterChips: false, liveSummary: "weight", sections: KITCHEN_SECTIONS },
  health: { mode: "standard", groupTable: false, filterChips: false, liveSummary: "weight", sections: KITCHEN_SECTIONS },
  coffee: { mode: "ratio", groupTable: false, filterChips: false, liveSummary: "ratio", sections: BAR_SECTIONS("BREW_PARAMS") },
  drinks: { mode: "ratio", groupTable: false, filterChips: false, liveSummary: "ratio", sections: BAR_SECTIONS("SERVE_PARAMS") },
};

const FALLBACK: VerticalBuilderConfig = CONFIGS.bakery;

export function getBuilderConfig(verticalId: string | null | undefined): VerticalBuilderConfig {
  return (verticalId && CONFIGS[verticalId]) || FALLBACK;
}

/**
 * ONT1 — per-vertical builder-group VOCABULARY. Tokens are canonical UPPERCASE;
 * they are the single source for BOTH the admin ingredient "default group per
 * vertical" selects AND the repository prune of Ingredient.defaultGroupJson
 * (G3/G10). R2b-2: pastry OWNS an 11-group pastry palette — NOT the bakery
 * seven (no LEAVENING-ferment vocabulary; LEAVENERS = chemical leavening only).
 * R2b-3: cooking OWNS a 10-group kitchen palette (pot-to-plate — no dough
 * metrics of any kind).
 */
export const INGREDIENT_GROUP_VOCAB: Record<string, string[]> = {
  // REG1a — NUTS_SEEDS joins the sweet surfaces (bakery/pastry)
  bakery: [
    "FLOURS",
    "LIQUIDS",
    "LEAVENING",
    "SALT",
    "FATS",
    "SWEETENERS",
    "ADD-INS",
    "NUTS_SEEDS",
  ],
  pastry: [
    "FLOURS",
    "SUGARS",
    "FATS",
    "EGGS",
    "DAIRY",
    "LIQUIDS",
    "LEAVENERS",
    "FLAVORINGS",
    "FILLINGS",
    "TOPPINGS",
    "NUTS_SEEDS",
    "OTHER",
  ],
  cooking: [
    "PROTEIN",
    "VEGETABLES",
    "BASE",
    "SAUCE",
    "LIQUID",
    "FAT",
    "SEASONING",
    "HERBS",
    "GARNISH",
    "OTHER",
  ],
  // REG1a — DISTILLATES join the clinical + bar palettes (عرقیات: rose
  // water, orange blossom … — herbal waters, NOT spirits; the platform
  // stays non-alcoholic: no ABV/distillate-of-grain token is added)
  health: [
    "PROTEIN",
    "PRODUCE",
    "GRAINS",
    "DAIRY",
    "FATS",
    "SWEETENERS",
    "FLUIDS",
    "DISTILLATES",
    "OTHER",
  ],
  // R2b-5 — the bar vocabularies (ratio worlds; NON-ALCOHOLIC platform:
  // there is intentionally no ABV/alcohol token anywhere)
  coffee: ["BEANS", "WATER", "MILK", "SWEETENERS", "SYRUPS", "SPICES", "ICE", "OTHER"],
  drinks: [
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
  ],
};

/** all verticals the vocabulary knows (registry ids may extend over time) */
export function ingredientGroupVocabulary(verticalId: string): string[] {
  return INGREDIENT_GROUP_VOCAB[verticalId] ?? INGREDIENT_GROUP_VOCAB.bakery;
}
