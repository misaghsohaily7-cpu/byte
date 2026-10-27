export type YeastType = "fresh" | "active-dry" | "instant";
export type YeastConversionConvention = "home" | "professional";

export interface YeastConversionInput {
  amountG: number;
  from: YeastType;
  to: YeastType;
  convention: YeastConversionConvention;
}

export interface YeastConversionResult extends YeastConversionInput {
  factor: number;
  targetG: number;
}

/**
 * Pairwise weight ratios synthesized from the cited manufacturer guidance.
 * Fresh → instant uses 1/3 (the published 0.33 is rounded); in the
 * professional convention fresh → active dry uses 0.4. Active and instant
 * dry yeast are treated as 1:1 for traditional doughs.
 */
export function yeastConversionFactor(
  from: YeastType,
  to: YeastType,
  convention: YeastConversionConvention,
): number {
  if (from === to || (from !== "fresh" && to !== "fresh")) return 1;

  const freshToDry = (dry: Exclude<YeastType, "fresh">) => {
    if (dry === "instant") return 1 / 3;
    return convention === "professional" ? 0.4 : 1 / 3;
  };

  return from === "fresh"
    ? freshToDry(to as Exclude<YeastType, "fresh">)
    : 1 / freshToDry(from as Exclude<YeastType, "fresh">);
}

export function calculateYeastConversion(input: YeastConversionInput): YeastConversionResult | null {
  const { amountG, from, to, convention } = input;
  if (!Number.isFinite(amountG) || amountG <= 0) return null;

  const factor = yeastConversionFactor(from, to, convention);
  const exactTarget = amountG * factor;
  if (!Number.isFinite(exactTarget) || exactTarget <= 0) return null;

  return {
    ...input,
    factor,
    targetG: Math.round(exactTarget * 10) / 10,
  };
}
