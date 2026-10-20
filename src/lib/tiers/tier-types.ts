/**
 * tier-types.ts (I8) — activity-tier vocabulary, ranking, labels + benefits.
 * PURE (no DB): shared by the calculator, the dashboard card, the public
 * badge and the admin list.
 */

export const ACTIVITY_TIERS = ["bronze", "silver", "gold", "platinum"] as const;
export type ActivityTier = (typeof ACTIVITY_TIERS)[number];

export function isActivityTier(v: string | null | undefined): v is ActivityTier {
  return !!v && (ACTIVITY_TIERS as readonly string[]).includes(v);
}

export function tierRank(t: ActivityTier): number {
  return ACTIVITY_TIERS.indexOf(t);
}

export const TIER_CONFIG: Record<ActivityTier, { label: string; icon: string; chip: string }> = {
  bronze: { label: "Bronze Creator", icon: "🥉", chip: "border-ink bg-bronze/20 text-ink" },
  silver: { label: "Silver Creator", icon: "🥈", chip: "border-ink bg-line text-ink" },
  gold: { label: "Gold Creator", icon: "🥇", chip: "border-ink bg-mustard text-ink-on-accent" },
  platinum: { label: "Platinum Creator", icon: "💎", chip: "border-ink bg-brand-deep text-surface" },
};

export const TIER_BENEFITS: Record<ActivityTier, string[]> = {
  bronze: ["Standard dashboard", "30-day analytics"],
  silver: ["Standard dashboard", "90-day analytics", "Silver badge", "Priority in creator listing"],
  gold: ["All Silver benefits", "Gold badge", "Featured in search", "Advanced analytics (referrers)"],
  platinum: [
    "All Gold benefits",
    "Platinum badge",
    "Homepage spotlight",
    "Priority support",
    "Early access to new features",
  ],
};

/** The raw signals a tier decision depends on (all numbers pre-computed). */
export type TierSignals = {
  recipeCount: number;
  totalViews: number;
  isVerified: boolean;
  /** published recipes touched in the last 30 / 90 days */
  recent30: number;
  recent90: number;
  accountAgeDays: number;
};

export type TierRequirement = {
  key: string;
  label: string;
  met: boolean;
  have: string;
  need: string;
};

/** Human-readable requirement checklist toward a target tier (dashboard). */
export function tierProgress(
  s: TierSignals,
  target: Exclude<ActivityTier, "bronze">,
): TierRequirement[] {
  const r = (key: string, label: string, have: number, need: number): TierRequirement => ({
    key,
    label,
    met: have >= need,
    have: String(have),
    need: `${need}+`,
  });
  const verified = (): TierRequirement => ({
    key: "verified",
    label: "Verified",
    met: s.isVerified,
    have: s.isVerified ? "yes" : "no",
    need: "required",
  });

  if (target === "silver") {
    return [
      r("recipes", "Published recipes", s.recipeCount, 5),
      r("views", "Profile views", s.totalViews, 1000),
    ];
  }
  if (target === "gold") {
    return [
      r("recipes", "Published recipes", s.recipeCount, 15),
      r("views", "Profile views", s.totalViews, 10_000),
      verified(),
      r("recent", "Recipes in last 30 days", s.recent30, 1),
    ];
  }
  return [
    r("recipes", "Published recipes", s.recipeCount, 30),
    r("views", "Profile views", s.totalViews, 50_000),
    verified(),
    r("recent", "Recipes in last 90 days", s.recent90, 3),
    r("age", "Account age (days)", s.accountAgeDays, 90),
  ];
}

/** The next tier above `current` (null at platinum). */
export function nextActivityTier(current: ActivityTier): Exclude<ActivityTier, "bronze"> | null {
  if (current === "bronze") return "silver";
  if (current === "silver") return "gold";
  if (current === "gold") return "platinum";
  return null;
}
