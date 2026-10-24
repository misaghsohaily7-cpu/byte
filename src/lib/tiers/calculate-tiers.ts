import { db } from "@/lib/db";
import { gatherTierSignals } from "@/lib/tiers/tier-helpers";
import {
  isActivityTier,
  tierRank,
  type ActivityTier,
  type TierSignals,
} from "@/lib/tiers/tier-types";

/**
 * calculate-tiers.ts (I8) — activity tiers.
 *
 * `calculateTier` is PURE (signals → tier). `planTierChange` is the PURE
 * grace-period decision. `calculateAllTiers` is the daily batch: it honours
 * a 30-day grace before any downgrade (never below bronze).
 */

export const GRACE_DAYS = 30;

/**
 * Highest matching tier (cumulative requirements). Bronze is the floor.
 *   platinum: 30+ published · 50k+ profile views · verified · 3 in 90d · 90d old
 *   gold:     15+ published · 10k+ views · verified · 1 in 30d
 *   silver:   5+ published · 1k+ views
 */
export function calculateTier(s: TierSignals): ActivityTier {
  if (
    s.recipeCount >= 30 &&
    s.totalViews >= 50_000 &&
    s.isVerified &&
    s.recent90 >= 3 &&
    s.accountAgeDays >= 90
  ) {
    return "platinum";
  }
  if (s.recipeCount >= 15 && s.totalViews >= 10_000 && s.isVerified && s.recent30 >= 1) {
    return "gold";
  }
  if (s.recipeCount >= 5 && s.totalViews >= 1_000) {
    return "silver";
  }
  return "bronze";
}

export type TierPlanAction = "none" | "upgrade" | "downgrade" | "start_grace" | "hold";

export type TierPlan = {
  action: TierPlanAction;
  /** the tier to PERSIST (grace actions keep the current tier) */
  tier: ActivityTier;
  /** the next grace deadline to persist (null clears it) */
  graceUntil: Date | null;
};

/**
 * Decide what to persist given the current tier, the freshly computed tier
 * and any active grace deadline.
 *   - computed >= current → upgrade (or none)
 *   - computed <  current, no grace → START a 30-day grace (keep tier)
 *   - computed <  current, grace active → HOLD (keep tier)
 *   - computed <  current, grace elapsed → DOWNGRADE
 */
export function planTierChange(input: {
  current: ActivityTier;
  computed: ActivityTier;
  graceUntil: Date | null;
  now: Date;
  graceDays?: number;
}): TierPlan {
  const { current, computed, graceUntil, now } = input;
  const graceDays = input.graceDays ?? GRACE_DAYS;

  if (tierRank(computed) >= tierRank(current)) {
    return computed === current
      ? { action: "none", tier: current, graceUntil: null }
      : { action: "upgrade", tier: computed, graceUntil: null };
  }
  if (graceUntil && now.getTime() >= graceUntil.getTime()) {
    return { action: "downgrade", tier: computed, graceUntil: null };
  }
  if (!graceUntil) {
    return {
      action: "start_grace",
      tier: current,
      graceUntil: new Date(now.getTime() + graceDays * 86_400_000),
    };
  }
  return { action: "hold", tier: current, graceUntil };
}

/** Daily batch over every influencer. */
export async function calculateAllTiers(now: Date = new Date()): Promise<{
  upgraded: number;
  downgraded: number;
  unchanged: number;
}> {
  const influencers = await db.user.findMany({
    where: { creatorEnabled: true },
    select: { id: true, activityTier: true, tierGraceUntil: true },
  });

  let upgraded = 0;
  let downgraded = 0;
  let unchanged = 0;

  for (const u of influencers) {
    const signals = await gatherTierSignals(u.id, now);
    const computed = calculateTier(signals);
    const current: ActivityTier = isActivityTier(u.activityTier) ? u.activityTier : "bronze";
    const plan = planTierChange({ current, computed, graceUntil: u.tierGraceUntil, now });

    const sameGraceDeadline =
      (u.tierGraceUntil?.getTime() ?? null) === (plan.graceUntil?.getTime() ?? null);
    if ((plan.action === "none" || plan.action === "hold") && sameGraceDeadline) {
      unchanged += 1;
      continue;
    }

    try {
      await db.user.update({
        where: { id: u.id },
        data: {
          ...(plan.tier !== current ? { activityTier: plan.tier, tierUpdatedAt: now } : {}),
          tierGraceUntil: plan.graceUntil,
        },
      });
    } catch {
      /* the row vanished between read + write (or a transient error) — skip */
      continue;
    }

    if (plan.action === "upgrade") upgraded += 1;
    else if (plan.action === "downgrade") downgraded += 1;
    else unchanged += 1; // start_grace keeps the tier
  }

  return { upgraded, downgraded, unchanged };
}
