/**
 * BREAD MATH (R4b-1) — pure functions for the Bread Builder live panel.
 *
 * CLIENT-SAFE (no server imports) — used by the recipe editor's running
 * summary + receipt preview, and by server-side validation.
 *
 * OWNER RULE: no hardcoded formulas in components — the water-contribution
 * factors live in the Ingredient REGISTRY (Ingredient.waterFactor: water
 * 1.0, milk 0.87, yogurt 0.85, egg 0.75 …). Everything here takes rows as
 * input and only does arithmetic.
 *
 * CONVENTIONS:
 *  - bakers_pct is relative to TOTAL FLOUR (rows with isFlour, flour=100).
 *  - WATER HYDRATION = Σ(pct × waterFactor) of rows treated as liquids /
 *    Σ flour pct × 100. "Water rows only" variant uses rows whose
 *    ingredient type is water.
 *  - PREFERMENT FOLD: preferment flour = baseFlour × flourPct/100 (EXTRA
 *    flour on top of the row flours), its water = preFlour × hydrationPct/
 *    100, its yeast = preFlour × yeastPct/100. Totals = rows + fold.
 *  - grams are computed against TOTAL flour (rows + preferment flour) so
 *    the receipt matches the hydration denominators.
 *  - Persian digits (۰-۹ and Persian separators) are normalized before
 *    parsing — inputs stay bilingual.
 */

export type MathRow = {
  /** stable row key (client-side id) */
  key: string;
  ingredientId: string;
  nameFa: string;
  nameEn: string;
  /** registry type: flour | water | salt | leaven | fat | additive (open) */
  type: string;
  /** the row's resolved group in the CALLER's vertical vocabulary — the
   * hydration gate keys on this ("LIQUIDS"), not on `type` (REG1c ruling:
   * milk is a dairy-typed LIQUIDS row and must count at its 0.87 factor) */
  group?: string;
  bakersPct: number;
  isFlour: boolean;
  isWater: boolean;
  /** registry water-contribution factor (defaults 1.0) */
  waterFactor: number;
};

export type Preferment = {
  present: boolean;
  type?: string;
  flourPct?: number;
  hydrationPct?: number;
  yeastPct?: number;
};

export type Target =
  | { mode: "pieces"; pieces: number; weightPerPieceG: number }
  | { mode: "total"; totalG: number };

export type BreadTotals = {
  flourPct: number; // Σ isFlour rows (should trend to 100 pre-fold)
  prefermentFlourPct: number;
  totalFlourPct: number; // rows + preferment fold
  waterHydrationPct: number; // pure-water rows only
  totalHydrationPct: number; // all liquid contributions (+ fold water)
  saltPct: number;
  totalDoughPct: number; // everything incl. fold
  totalFlourG: number;
  totalDoughG: number;
  perPieceG: number | null;
  /** receipt: grams per row (against totalFlourG) + preferment lines */
  receipt: { nameFa: string; nameEn: string; grams: number; pct: number }[];
  prefermentReceipt: { labelFa: string; labelEn: string; grams: number }[];
  /** formula completeness gate: ≥1 flour row with pct > 0 */
  hasFlour: boolean;
};

/** Normalize Persian/Arabic digits + separators to ASCII numerals. */
export function normalizeNumberInput(raw: string): string {
  const fa = "۰۱۲۳۴۵۶۷۸۹";
  const ar = "٠١٢٣٤٥٦٧٨٩";
  return raw
    .replace(/[۰-۹]/g, (d) => String(fa.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ar.indexOf(d)))
    .replace(/[٫,]/g, ".");
}

export function toNumber(raw: string | number | null | undefined): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  if (!raw) return 0;
  const n = parseFloat(normalizeNumberInput(String(raw)).trim());
  return Number.isFinite(n) ? n : 0;
}

export function computeBreadTotals(
  rows: MathRow[],
  preferment: Preferment,
  target: Target | null,
): BreadTotals {
  const safeRows = rows.filter(
    (r) => Number.isFinite(r.bakersPct) && r.bakersPct !== 0,
  );

  const flourPct = safeRows
    .filter((r) => r.isFlour)
    .reduce((s, r) => s + r.bakersPct, 0);

  const preFlourPct =
    preferment.present && preferment.flourPct && preferment.flourPct > 0
      ? preferment.flourPct
      : 0;
  const totalFlourPct = flourPct + preFlourPct;

  // hydration numerators (pct×factor sums, relative to row flour = flourPct)
  // REG1c — the gate is the row's resolved GROUP === "LIQUIDS" (owner
  // ruling), weighted by waterFactor: water counts at 1.0, milk at 0.87,
  // any LIQUIDS row at its registry factor. A row in any other group never
  // contributes, no matter its type or (irrelevant) default factor — butter
  // is FATS, egg is ADD-INS, flour is the denominator.
  let waterOnly = 0; // pure-water rows (factor 1.0)
  let allLiquid = 0; // every liquid row's water contribution
  let saltPct = 0;
  let totalDoughPct = 0;
  for (const r of safeRows) {
    if (r.type === "salt") saltPct += r.bakersPct;
    if (r.group === "LIQUIDS") {
      const contrib = r.bakersPct * (r.waterFactor || 1);
      waterOnly += r.isWater ? r.bakersPct : 0;
      allLiquid += contrib;
    }
    totalDoughPct += r.bakersPct;
  }

  // preferment fold (percent points relative to ROW flour)
  const preFlourPts = preFlourPct;
  const preWaterPts =
    preferment.present && preferment.hydrationPct && preFlourPct > 0
      ? (preFlourPct * preferment.hydrationPct) / 100
      : 0;
  const preYeastPts =
    preferment.present && preferment.yeastPct && preFlourPct > 0
      ? (preFlourPct * preferment.yeastPct) / 100
      : 0;
  totalDoughPct += preFlourPts + preWaterPts + preYeastPts;

  const waterHydrationPct =
    flourPct > 0 ? (waterOnly / flourPct) * 100 : 0;
  const totalHydrationPct =
    flourPct > 0 ? ((allLiquid + preWaterPts) / totalFlourPct) * 100 : 0;

  // `totalDoughPct` already includes the row flour (normally 100%). Divide
  // by that total percentage directly; adding another 100% here counts the
  // flour twice and makes the ingredient receipt smaller than its target.
  const requestedDoughG =
    target && target.mode === "pieces" && target.pieces > 0 && target.weightPerPieceG > 0
      ? target.pieces * target.weightPerPieceG
      : target && target.mode === "total" && target.totalG > 0
        ? target.totalG
        : 0;
  const doughFraction = totalDoughPct / 100;
  const totalFlourG = requestedDoughG > 0 && doughFraction > 0
    ? requestedDoughG / doughFraction
    : totalFlourPct > 0
      ? 1000 // anchor preview at 1kg flour when no valid target exists
      : 0;

  const totalDoughG = totalFlourG * doughFraction;
  const perPieceG =
    target && target.mode === "pieces" && target.pieces > 0
      ? totalDoughG / target.pieces
      : null;

  const receipt = safeRows.map((r) => ({
    nameFa: r.nameFa,
    nameEn: r.nameEn,
    pct: r.bakersPct,
    grams: (r.bakersPct / 100) * totalFlourG,
  }));

  const prefermentReceipt: { labelFa: string; labelEn: string; grams: number }[] =
    [];
  if (preFlourPts > 0) {
    prefermentReceipt.push({
      labelFa: "آرد خمیرِ مقدم",
      labelEn: "preferment flour",
      grams: (preFlourPts / 100) * totalFlourG,
    });
    if (preWaterPts > 0) {
      prefermentReceipt.push({
        labelFa: "آب خمیرِ مقدم",
        labelEn: "preferment water",
        grams: (preWaterPts / 100) * totalFlourG,
      });
    }
    if (preYeastPts > 0) {
      prefermentReceipt.push({
        labelFa: "مخمر خمیرِ مقدم",
        labelEn: "preferment yeast",
        grams: (preYeastPts / 100) * totalFlourG,
      });
    }
  }

  return {
    flourPct,
    prefermentFlourPct: preFlourPts,
    totalFlourPct,
    waterHydrationPct,
    totalHydrationPct,
    saltPct,
    totalDoughPct,
    totalFlourG,
    totalDoughG,
    perPieceG,
    receipt,
    prefermentReceipt,
    hasFlour: safeRows.some((r) => r.isFlour && r.bakersPct > 0),
  };
}

/** Publish gate — mirrors the editor's honest completeness checks. */
export function publishBlockers(input: {
  titleFa?: string | null;
  titleEn?: string | null;
  rows: MathRow[];
  totals: BreadTotals;
  target: Target | null;
  steps: { text_fa: string }[];
}): string[] {
  const blockers: string[] = [];
  if (!input.titleFa?.trim()) blockers.push("titleFa");
  if (!input.titleEn?.trim()) blockers.push("titleEn");
  if (!input.totals.hasFlour) blockers.push("flour");
  if (!input.target) blockers.push("target");
  const stepsWithFa = input.steps.filter((s) => s.text_fa?.trim().length > 0);
  if (stepsWithFa.length === 0) blockers.push("steps");
  return blockers;
}
