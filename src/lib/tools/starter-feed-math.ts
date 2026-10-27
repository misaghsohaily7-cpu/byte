/**
 * Weight-based sourdough starter build calculator.
 *
 * Ratios are seed starter : flour : water by weight. The output is rounded
 * to 0.1 g and the final component absorbs any rounding remainder so the
 * displayed rows always add up to the requested target weight.
 */

export interface StarterFeedRatio {
  key: string;
  seed: number;
  flour: number;
  water: number;
}

export const STARTER_FEED_RATIOS: StarterFeedRatio[] = [
  { key: "1:1:1", seed: 1, flour: 1, water: 1 },
  { key: "1:2:2", seed: 1, flour: 2, water: 2 },
  { key: "1:4:4", seed: 1, flour: 4, water: 4 },
];

export interface StarterFeedAmounts {
  seedG: number;
  flourG: number;
  waterG: number;
  totalG: number;
}

export function calculateStarterFeed(
  totalG: number,
  ratio: Pick<StarterFeedRatio, "seed" | "flour" | "water">,
): StarterFeedAmounts | null {
  const parts = [ratio.seed, ratio.flour, ratio.water];
  const partTotal = parts.reduce((sum, part) => sum + part, 0);
  if (
    !Number.isFinite(totalG) || totalG <= 0 ||
    parts.some((part) => !Number.isFinite(part) || part <= 0) ||
    !Number.isFinite(partTotal) || partTotal <= 0
  ) return null;

  const totalTenths = Math.round(totalG * 10);
  const seedTenths = Math.round(totalTenths * ratio.seed / partTotal);
  const flourTenths = Math.round(totalTenths * ratio.flour / partTotal);
  const waterTenths = totalTenths - seedTenths - flourTenths;
  if (seedTenths <= 0 || flourTenths <= 0 || waterTenths <= 0) return null;

  return {
    seedG: seedTenths / 10,
    flourG: flourTenths / 10,
    waterG: waterTenths / 10,
    totalG: totalTenths / 10,
  };
}
