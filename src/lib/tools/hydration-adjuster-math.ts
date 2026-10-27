export interface HydrationAdjustmentInput {
  flourG: number;
  currentLiquidG: number;
  targetHydrationPct: number;
}

export interface HydrationAdjustmentResult extends HydrationAdjustmentInput {
  currentHydrationPct: number;
  targetLiquidG: number;
  liquidChangeG: number;
}

/** Baker's hydration is total formula liquid divided by total flour weight. */
export function calculateHydrationAdjustment(
  input: HydrationAdjustmentInput,
): HydrationAdjustmentResult | null {
  const { flourG, currentLiquidG, targetHydrationPct } = input;
  if (
    !Number.isFinite(flourG) || flourG <= 0 ||
    !Number.isFinite(currentLiquidG) || currentLiquidG < 0 ||
    !Number.isFinite(targetHydrationPct) || targetHydrationPct < 0 || targetHydrationPct > 300
  ) return null;

  const currentHydrationPct = (currentLiquidG / flourG) * 100;
  const targetLiquidG = flourG * targetHydrationPct / 100;
  if (!Number.isFinite(currentHydrationPct) || !Number.isFinite(targetLiquidG)) return null;

  return {
    ...input,
    currentHydrationPct: Math.round(currentHydrationPct * 10) / 10,
    targetLiquidG: Math.round(targetLiquidG * 10) / 10,
    liquidChangeG: Math.round((targetLiquidG - currentLiquidG) * 10) / 10,
  };
}
