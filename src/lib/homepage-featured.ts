/** Pick one stable input candidate for the homepage spotlight generation. */
export function pickRandomFeatured<T>(candidates: readonly T[], random: () => number = Math.random): T | undefined {
  if (candidates.length === 0) return undefined;

  const sample = random();
  const bounded = Number.isFinite(sample) ? Math.min(Math.max(sample, 0), 1 - Number.EPSILON) : 0;
  return candidates[Math.floor(bounded * candidates.length)];
}
