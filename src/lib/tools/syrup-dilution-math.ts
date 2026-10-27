export type SyrupDilutionMode = "syrup" | "dilute";

export interface SyrupInput {
  totalMassG: number;
  targetBrix: number;
}

export interface SyrupResult extends SyrupInput {
  sugarG: number;
  waterG: number;
}

export function calculateSyrup(input: SyrupInput): SyrupResult | null {
  const { totalMassG, targetBrix } = input;
  if (!Number.isFinite(totalMassG) || totalMassG <= 0 || totalMassG > 1_000_000) return null;
  if (!Number.isFinite(targetBrix) || targetBrix < 0 || targetBrix > 72) return null;
  const sugarG = Math.round((totalMassG * targetBrix / 100) * 10) / 10;
  return { ...input, sugarG, waterG: Math.round((totalMassG - sugarG) * 10) / 10 };
}

export interface BeverageDilutionInput {
  concentrateMassG: number;
  sourceBrix: number;
  targetBrix: number;
}

export interface BeverageDilutionResult extends BeverageDilutionInput {
  status: "ready" | "target-too-strong";
  waterToAddG: number;
  finalMassG: number;
}

/** Mass-balance estimate; assumes water is the only added ingredient. */
export function calculateBeverageDilution(input: BeverageDilutionInput): BeverageDilutionResult | null {
  const { concentrateMassG, sourceBrix, targetBrix } = input;
  if (!Number.isFinite(concentrateMassG) || concentrateMassG <= 0 || concentrateMassG > 1_000_000) return null;
  if (!Number.isFinite(sourceBrix) || sourceBrix < 0 || sourceBrix > 100) return null;
  if (!Number.isFinite(targetBrix) || targetBrix < 0 || targetBrix > 100) return null;
  if (targetBrix > sourceBrix) {
    return { ...input, status: "target-too-strong", waterToAddG: 0, finalMassG: concentrateMassG };
  }
  if (targetBrix === 0) return null;

  const finalMassG = Math.round((concentrateMassG * sourceBrix / targetBrix) * 10) / 10;
  return {
    ...input,
    status: "ready",
    finalMassG,
    waterToAddG: Math.round((finalMassG - concentrateMassG) * 10) / 10,
  };
}
