import ui from "./ui.json";
import type { Article, Formula } from "./types";

/**
 * BYTE data layer - SHARED half (R3-M Step 3, repository switch).
 *
 * Client-safe, context-free, Prisma-free: pure helpers + static registries
 * (ui.json) needed by BOTH the server ("@/data") and the browser
 * ("@/data/client"). NOTHING in this module may import @prisma/client.
 * (MEGA P3: the lab-modules.json hub registry was replaced by the typed
 * CALCULATOR REGISTRY at src/lib/tools/calculator-registry.ts.)
 *
 * Content (recipes/variations/articles/products/tags/verticals/ingredients)
 * now lives in PostgreSQL: the server module ("@/data") maps Prisma rows 1:1
 * onto the shapes in ./types.ts, and "@/data/client" serves the same shapes
 * to the browser from the layout-level content snapshot.
 *
 * Bilingual convention: every localizable field exists as `xxx_fa` / `xxx_en` pairs.
 * Persian (fa) is the default language of the product.
 */

export type {
  Article,
  Difficulty,
  Fermentation,
  FermentationType,
  Formula,
  FormulaItem,
  FormulaTarget,
  Ingredient,
  Product,
  ProductVariant,
  RecipeCardSummary,
  RecipeFamily,
  StepBlock,
  Tag,
  Variation,
  Vertical,
} from "./types";
// shared aliases
export type Bilingual = Record<string, unknown>;
export type Lang = "fa" | "en";

/** Canonical display names keep the product's built-in worlds bilingual even
 * when an older database row is missing one localized label. */
export const CANONICAL_VERTICAL_NAMES: Record<string, { fa: string; en: string }> = {
  bakery: { fa: "نان", en: "Bakery" },
  cooking: { fa: "آشپزی", en: "Cooking" },
  coffee: { fa: "قهوه", en: "Coffee" },
  drinks: { fa: "نوشیدنی", en: "Drinks" },
  health: { fa: "سلامتی", en: "Health" },
  pastry: { fa: "شیرینی", en: "Pastry" },
};

export function resolveVerticalName(
  id: string,
  nameFa: string | null | undefined,
  nameEn: string | null | undefined,
  lang: Lang,
): string {
  const localized = lang === "fa" ? nameFa : nameEn;
  if (localized?.trim()) return localized;
  const canonical = CANONICAL_VERTICAL_NAMES[id]?.[lang];
  if (canonical) return canonical;
  const otherLocale = lang === "fa" ? nameEn : nameFa;
  return otherLocale?.trim() || id;
}

export const UI = ui as unknown as Record<string, Record<string, unknown>>;

/* ------------------------------------------------------------------ */
/* Bilingual field picking                                             */
/* ------------------------------------------------------------------ */

/**
 * Pick the `${field}_${lang}` value from a bilingual object.
 * Falls back: current lang -> fa -> en -> empty string.
 */
export function pickField(obj: Bilingual, field: string, lang: Lang): string {
  const primary = obj[`${field}_${lang}`];
  if (typeof primary === "string" && primary.trim()) return primary;
  const fa = obj[`${field}_fa`];
  if (typeof fa === "string" && fa.trim()) return fa;
  const en = obj[`${field}_en`];
  if (typeof en === "string" && en.trim()) return en;
  return "";
}

/* ------------------------------------------------------------------ */
/* Persian-aware text normalization (search)                           */
/* ------------------------------------------------------------------ */

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/**
 * Normalize a string for Persian-aware search:
 * - Arabic yeh/keh → Persian yeh/kaf (ي→ی, ك→ک)
 * - strip ZWNJ (نیم‌فاصله)
 * - Persian (۰-۹) and Arabic-Indic (٠-٩) digits → Latin digits
 */
export function normalizeFa(input: string): string {
  return input
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ی")
    .replace(/\u200c/g, "")
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/* ------------------------------------------------------------------ */
/* Reading time                                                        */
/* ------------------------------------------------------------------ */

/**
 * Reading-time estimate for an article, in whole minutes (min 1).
 * ~200 words per minute for both fa and en; rounds UP so an estimate
 * never undercuts the actual read.
 */
export function getReadingMinutes(article: Article, lang: Lang): number {
  const storedEstimate = lang === "fa" ? article.reading_minutes_fa : article.reading_minutes_en;
  if (article.body_fa.length === 0 && article.body_en.length === 0 && typeof storedEstimate === "number") {
    return Math.max(1, storedEstimate);
  }
  const body = lang === "fa" ? article.body_fa : article.body_en;
  const text = body.flatMap((block) => {
    if (block.type === "paragraph") return [block.text];
    if (block.type === "video") return [lang === "fa" ? block.caption_fa ?? "" : block.caption_en ?? ""];
    return [lang === "fa" ? block.alt_fa ?? "" : block.alt_en ?? ""];
  }).join(" ");
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

/* ------------------------------------------------------------------ */
/* Formula math (baker's percentages -> grams) - pure, registry-free   */
/* ------------------------------------------------------------------ */

/** Total dough weight the formula targets, in grams. */
export function formulaTotalG(formula: Formula): number {
  return formula.target.pieces * formula.target.weight_per_piece_g;
}

/** Flour weight (total of all is_flour items' baker's pct = 100) in grams. */
export function formulaFlourG(formula: Formula): number {
  const totalPct = formula.items.reduce((sum, item) => sum + item.bakers_pct, 0);
  if (totalPct <= 0) return 0;
  return (formulaTotalG(formula) * 100) / totalPct;
}

/** Grams for a single formula item, derived from its baker's percentage. */
export function itemGrams(formula: Formula, itemBakersPct: number): number {
  return (formulaFlourG(formula) * itemBakersPct) / 100;
}

/** Hydration % of a formula (sum of is_water items). */
export function formulaHydration(formula: Formula): number {
  return formula.items
    .filter((i) => i.is_water)
    .reduce((sum, i) => sum + i.bakers_pct, 0);
}

/**
 * Grams for every item when the FLOUR total is anchored at `flourG`.
 * (DOUGH.CALC "BY FLOUR" mode - the user dials a flour weight, everything
 * else follows the baker's percentages.)
 */
export function formulaRowsAtFlour(formula: Formula, flourG: number): number[] {
  return formula.items.map((item) => (flourG * item.bakers_pct) / 100);
}

/**
 * Flour weight that yields `totalG` of total dough for this formula.
 * (DOUGH.CALC "BY TOTAL"/"PIECES x WEIGHT" modes - invert the sum.)
 */
export function flourFromTotal(formula: Formula, totalG: number): number {
  const totalPct = formula.items.reduce((sum, item) => sum + item.bakers_pct, 0);
  if (totalPct <= 0) return 0;
  return (totalG * 100) / totalPct;
}

/* ------------------------------------------------------------------ */
/* Shared serializable search hit shape for server results and UI rows. */
/* ------------------------------------------------------------------ */

export interface SearchHit {
  type: "recipe" | "variation" | "article" | "tool" | "playlist" | "product";
  slug: string;
  /** recipe slug for variation hits (deep link target) */
  recipeSlug?: string;
  titleFa: string;
  titleEn: string;
  excerptFa: string;
  excerptEn: string;
  image?: string | null;
  vertical?: string | null;
  metaFa?: string | null;
  metaEn?: string | null;
  toolIcon?: string | null;
  tags?: string[];
  score?: number;
}
