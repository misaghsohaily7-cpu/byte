export const TIER_ORDER = ["bronze", "silver", "gold", "platinum"];
export const GRACE_DAYS = 30;
export const DAY_MS = 86_400_000;

/** Daily rollups already include retained raw days; only today's raw views are additional. */
export function totalCreatorViews(rolledUpViews, unrolledTodayViews) {
  return Number(rolledUpViews ?? 0) + Number(unrolledTodayViews ?? 0);
}

const rank = (tier) => Math.max(0, TIER_ORDER.indexOf(tier));

export function calculateTier(stats) {
  if (stats.recipeCount >= 30 && stats.totalViews >= 50_000 && stats.isVerified && stats.recent90 >= 3 && stats.accountAgeDays >= 90) return "platinum";
  if (stats.recipeCount >= 15 && stats.totalViews >= 10_000 && stats.isVerified && stats.recent30 >= 1) return "gold";
  if (stats.recipeCount >= 5 && stats.totalViews >= 1_000) return "silver";
  return "bronze";
}

export function planTierChange({ current, computed, graceUntil, now }) {
  if (rank(computed) >= rank(current)) {
    return computed === current
      ? { action: "none", tier: current, graceUntil: null }
      : { action: "upgrade", tier: computed, graceUntil: null };
  }
  if (graceUntil && now.getTime() >= graceUntil.getTime()) {
    return { action: "downgrade", tier: computed, graceUntil: null };
  }
  if (!graceUntil) {
    return { action: "start_grace", tier: current, graceUntil: new Date(now.getTime() + GRACE_DAYS * DAY_MS) };
  }
  return { action: "hold", tier: current, graceUntil };
}
