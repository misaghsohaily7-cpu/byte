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
};

export const BAKERY_GROUPS: { key: string; fa: string }[] = [
  { key: "FLOURS", fa: "آردها" },
  { key: "LIQUIDS", fa: "مایعات" },
  { key: "LEAVENING", fa: "ورزآورنده" },
  { key: "SALT", fa: "نمک" },
  { key: "FATS", fa: "چربی‌ها" },
  { key: "SWEETENERS", fa: "شیرین‌کننده" },
  { key: "ADD-INS", fa: "افزودنی‌ها" },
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
  { key: "OTHER", fa: "دیگر" },
];

export function groupsForVertical(verticalId: string): { key: string; fa: string }[] {
  return verticalId === "pastry" ? PASTRY_GROUPS : BAKERY_GROUPS;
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

/* ── the dispatcher mapping (recipe-editor consumes this) ─────── */

export type BuilderSurface = "bakery" | "pastry" | "generic";

/**
 * R2b dispatch: extracted surfaces own their vertical; everything else still
 * renders the generic BreadBuilder (R2b-3/4 own those).
 */
export function builderSurfaceForVertical(
  verticalId: string | null | undefined,
): BuilderSurface {
  if (verticalId === "bakery") return "bakery";
  if (verticalId === "pastry") return "pastry";
  return "generic";
}
