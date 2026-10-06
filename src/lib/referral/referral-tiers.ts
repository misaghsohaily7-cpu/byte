/**
 * referral-tiers.ts (I7) — PURE tier computation from a SUCCESSFUL referral
 * count (friend signed up AND got a first recipe approved). Cumulative
 * thresholds: 5 · 10 · 25.
 */

export type ReferralTier = "none" | "community_builder" | "top_creator" | "platform_ambassador";

export const TIER_THRESHOLDS = {
  community_builder: 5,
  top_creator: 10,
  platform_ambassador: 25,
} as const;

export function referralTier(successfulReferrals: number): ReferralTier {
  if (successfulReferrals >= TIER_THRESHOLDS.platform_ambassador) return "platform_ambassador";
  if (successfulReferrals >= TIER_THRESHOLDS.top_creator) return "top_creator";
  if (successfulReferrals >= TIER_THRESHOLDS.community_builder) return "community_builder";
  return "none";
}

export const TIER_LABEL: Record<ReferralTier, string> = {
  none: "",
  community_builder: "Community Builder",
  top_creator: "Top Creator",
  platform_ambassador: "Platform Ambassador",
};

/** The next tier + how many more successful referrals reach it (null = max). */
export function nextTier(
  successfulReferrals: number,
): { tier: Exclude<ReferralTier, "none">; remaining: number } | null {
  const order: Exclude<ReferralTier, "none">[] = ["community_builder", "top_creator", "platform_ambassador"];
  for (const tier of order) {
    const need = TIER_THRESHOLDS[tier];
    if (successfulReferrals < need) return { tier, remaining: need - successfulReferrals };
  }
  return null;
}
