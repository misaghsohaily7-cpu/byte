import { db } from "@/lib/db";
import { getEntityTotalViews } from "@/lib/repositories/analytics";
import type { TierSignals } from "@/lib/tiers/tier-types";

/**
 * tier-helpers.ts (I8) — the DB reads behind a tier decision. `daysSince` is
 * pure; everything else is one indexed count per signal.
 */

export function daysSince(date: Date, now: Date = new Date()): number {
  return Math.floor((now.getTime() - date.getTime()) / 86_400_000);
}

/** Approved + published recipes only (drafts/awaiting/rejected excluded). */
export async function countPublishedRecipes(userId: string): Promise<number> {
  return db.recipe.count({
    where: { authorId: userId, published: true, approvalStatus: "approved" },
  });
}

/** Approved + published recipes touched within the last `days` days. */
export async function countRecentRecipes(userId: string, days: number, now: Date = new Date()): Promise<number> {
  const since = new Date(now.getTime() - days * 86_400_000);
  return db.recipe.count({
    where: { authorId: userId, published: true, approvalStatus: "approved", updatedAt: { gte: since } },
  });
}

/** All-time views of the creator's PROFILE page (entityType "creator"). */
export async function getTotalProfileViews(userId: string): Promise<number> {
  return getEntityTotalViews("creator", userId);
}

/** Gather every signal a single creator's tier needs (parallel reads). */
export async function gatherTierSignals(userId: string, now: Date = new Date()): Promise<TierSignals> {
  const [user, recipeCount, totalViews, recent30, recent90] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { isVerified: true, createdAt: true } }),
    countPublishedRecipes(userId),
    getTotalProfileViews(userId),
    countRecentRecipes(userId, 30, now),
    countRecentRecipes(userId, 90, now),
  ]);
  return {
    recipeCount,
    totalViews,
    isVerified: !!user?.isVerified,
    recent30,
    recent90,
    accountAgeDays: user ? daysSince(user.createdAt, now) : 0,
  };
}
