/**
 * calculate-tiers.mjs (I8) — daily activity-tier calculation. Self-contained
 * (mirrors src/lib/tiers/*) so it runs with plain node, like the other
 * scripts. Honours a 30-day grace before downgrading; bronze is the floor.
 *
 * Run: node scripts/calculate-tiers.mjs
 */

import { PrismaClient } from "@prisma/client";

const db = new PrismaClient({ log: ["error"] });

const ORDER = ["bronze", "silver", "gold", "platinum"];
const rank = (t) => Math.max(0, ORDER.indexOf(t));
const GRACE_DAYS = 30;
const DAY = 86_400_000;

async function countPublishedRecipes(userId) {
  return db.recipe.count({ where: { authorId: userId, published: true, approvalStatus: "approved" } });
}
async function countRecentRecipes(userId, days, now) {
  const since = new Date(now.getTime() - days * DAY);
  return db.recipe.count({
    where: { authorId: userId, published: true, approvalStatus: "approved", updatedAt: { gte: since } },
  });
}
async function totalProfileViews(userId) {
  const [daily, raw] = await Promise.all([
    db.pageViewDaily.aggregate({ where: { entityType: "creator", entityId: userId }, _sum: { views: true } }),
    db.pageView.count({ where: { entityType: "creator", entityId: userId } }),
  ]);
  return (daily._sum.views ?? 0) + raw;
}

function calculateTier(s) {
  if (s.recipeCount >= 30 && s.totalViews >= 50000 && s.isVerified && s.recent90 >= 3 && s.accountAgeDays >= 90) return "platinum";
  if (s.recipeCount >= 15 && s.totalViews >= 10000 && s.isVerified && s.recent30 >= 1) return "gold";
  if (s.recipeCount >= 5 && s.totalViews >= 1000) return "silver";
  return "bronze";
}

function planTierChange({ current, computed, graceUntil, now }) {
  if (rank(computed) >= rank(current)) {
    return computed === current ? { action: "none", tier: current, graceUntil: null } : { action: "upgrade", tier: computed, graceUntil: null };
  }
  if (graceUntil && now.getTime() >= graceUntil.getTime()) return { action: "downgrade", tier: computed, graceUntil: null };
  if (!graceUntil) return { action: "start_grace", tier: current, graceUntil: new Date(now.getTime() + GRACE_DAYS * DAY) };
  return { action: "hold", tier: current, graceUntil };
}

async function main() {
  const now = new Date();
  const influencers = await db.user.findMany({
    where: { role: "influencer" },
    select: { id: true, activityTier: true, tierGraceUntil: true, isVerified: true, createdAt: true },
  });

  let upgraded = 0;
  let downgraded = 0;
  let unchanged = 0;

  for (const u of influencers) {
    const [recipeCount, totalViews, recent30, recent90] = await Promise.all([
      countPublishedRecipes(u.id),
      totalProfileViews(u.id),
      countRecentRecipes(u.id, 30, now),
      countRecentRecipes(u.id, 90, now),
    ]);
    const accountAgeDays = Math.floor((now.getTime() - u.createdAt.getTime()) / DAY);
    const computed = calculateTier({ recipeCount, totalViews, isVerified: !!u.isVerified, recent30, recent90, accountAgeDays });
    const current = ORDER.includes(u.activityTier) ? u.activityTier : "bronze";
    const plan = planTierChange({ current, computed, graceUntil: u.tierGraceUntil, now });

    const sameGraceDeadline = (u.tierGraceUntil?.getTime() ?? null) === (plan.graceUntil?.getTime() ?? null);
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
      continue; // row vanished between read + write
    }
    if (plan.action === "upgrade") upgraded += 1;
    else if (plan.action === "downgrade") downgraded += 1;
    else unchanged += 1;
  }

  console.log(`tiers: ${upgraded} upgraded, ${downgraded} downgraded, ${unchanged} unchanged`);
}

main()
  .catch((e) => {
    console.error("TIER CALC FAILED:", e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
