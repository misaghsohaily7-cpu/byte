/**
 * calculate-tiers.mjs (I8) — daily activity-tier calculation.
 *
 * Counts are grouped in PostgreSQL instead of issuing four queries per
 * influencer. An advisory transaction lock prevents duplicate scheduled
 * runs. Tier thresholds and grace behavior live in scripts/lib/tiers.mjs.
 *
 * Run: node scripts/calculate-tiers.mjs
 */

import { Prisma, PrismaClient } from "@prisma/client";
import { calculateTier, planTierChange, TIER_ORDER, totalCreatorViews } from "./lib/tiers.mjs";
import { withSerializableRetry } from "./lib/serializable-retry.mjs";

const db = new PrismaClient({ log: ["error"] });
const UPDATE_BATCH_SIZE = 500;
const DAY_MS = 86_400_000;

function countsBy(rows, field) {
  return new Map(rows.map((row) => [row[field], Number(row._count._all)]));
}

function sumsBy(rows, field, value) {
  return new Map(rows.map((row) => [row[field], Number(row._sum[value] ?? 0)]));
}

async function applyTierUpdates(tx, updates) {
  for (let offset = 0; offset < updates.length; offset += UPDATE_BATCH_SIZE) {
    const batch = updates.slice(offset, offset + UPDATE_BATCH_SIZE);
    const values = batch.map((row) => Prisma.sql`(
      ${row.id},
      ${row.tier}::text,
      ${row.tierUpdatedAt}::timestamp,
      ${row.graceUntil}::timestamp,
      ${row.updatedAt}::timestamp
    )`);

    await tx.$executeRaw(Prisma.sql`
      UPDATE "User" AS target
      SET
        "activityTier" = COALESCE(changes."tier", target."activityTier"),
        "tierUpdatedAt" = COALESCE(changes."tierUpdatedAt", target."tierUpdatedAt"),
        "tierGraceUntil" = changes."graceUntil",
        "updatedAt" = changes."updatedAt"
      FROM (VALUES ${Prisma.join(values)}) AS changes("id", "tier", "tierUpdatedAt", "graceUntil", "updatedAt")
      WHERE target."id" = changes."id"
    `);
  }
}

async function main() {
  const startedAt = Date.now();
  const now = new Date();
  const since30 = new Date(now.getTime() - 30 * DAY_MS);
  const since90 = new Date(now.getTime() - 90 * DAY_MS);

  const result = await withSerializableRetry(() => db.$transaction(async (tx) => {
    const [lock] = await tx.$queryRaw`
      SELECT pg_try_advisory_xact_lock(hashtext('byte.creator-tiers')) AS "locked"
    `;
    if (!lock?.locked) return { skipped: true, upgraded: 0, downgraded: 0, unchanged: 0 };

    const influencers = await tx.user.findMany({
      where: { creatorEnabled: true },
      select: { id: true, activityTier: true, tierGraceUntil: true, isVerified: true, createdAt: true },
    });
    if (influencers.length === 0) {
      return { skipped: false, upgraded: 0, downgraded: 0, unchanged: 0 };
    }

    const ids = influencers.map((user) => user.id);
    const recipeGate = { authorId: { in: ids }, published: true, approvalStatus: "approved" };
    const [recipeTotals, recipeRecent30, recipeRecent90, dailyViews, rawViews] = await Promise.all([
      tx.recipe.groupBy({ by: ["authorId"], where: recipeGate, _count: { _all: true } }),
      tx.recipe.groupBy({ by: ["authorId"], where: { ...recipeGate, updatedAt: { gte: since30 } }, _count: { _all: true } }),
      tx.recipe.groupBy({ by: ["authorId"], where: { ...recipeGate, updatedAt: { gte: since90 } }, _count: { _all: true } }),
      tx.pageViewDaily.groupBy({
        by: ["entityId"],
        where: { entityType: "creator", entityId: { in: ids } },
        _sum: { views: true },
      }),
      tx.pageView.groupBy({
        by: ["entityId"],
        // The rollup job retains raw rows for 90 days, but those days are
        // already represented in PageViewDaily. Today's rows are not rolled
        // up yet and are the only raw views to add to the lifetime total.
        where: { entityType: "creator", entityId: { in: ids }, date: { gte: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) } },
        _count: { _all: true },
      }),
    ]);

    const totalRecipes = countsBy(recipeTotals, "authorId");
    const recent30 = countsBy(recipeRecent30, "authorId");
    const recent90 = countsBy(recipeRecent90, "authorId");
    const archivedViews = sumsBy(dailyViews, "entityId", "views");
    const unrolledViews = countsBy(rawViews, "entityId");
    const updates = [];
    let upgraded = 0;
    let downgraded = 0;
    let unchanged = 0;

    for (const user of influencers) {
      const recipeCount = totalRecipes.get(user.id) ?? 0;
      const totalViews = totalCreatorViews(archivedViews.get(user.id), unrolledViews.get(user.id));
      const accountAgeDays = Math.floor((now.getTime() - user.createdAt.getTime()) / DAY_MS);
      const computed = calculateTier({
        recipeCount,
        totalViews,
        isVerified: Boolean(user.isVerified),
        recent30: recent30.get(user.id) ?? 0,
        recent90: recent90.get(user.id) ?? 0,
        accountAgeDays,
      });
      const current = TIER_ORDER.includes(user.activityTier) ? user.activityTier : "bronze";
      const plan = planTierChange({ current, computed, graceUntil: user.tierGraceUntil, now });
      const sameGraceDeadline = (user.tierGraceUntil?.getTime() ?? null) === (plan.graceUntil?.getTime() ?? null);
      if ((plan.action === "none" || plan.action === "hold") && sameGraceDeadline) {
        unchanged += 1;
        continue;
      }

      const tierChanged = plan.tier !== current;
      updates.push({
        id: user.id,
        tier: tierChanged ? plan.tier : null,
        tierUpdatedAt: tierChanged ? now : null,
        graceUntil: plan.graceUntil,
        updatedAt: now,
      });
      if (plan.action === "upgrade") upgraded += 1;
      else if (plan.action === "downgrade") downgraded += 1;
      else unchanged += 1;
    }

    await applyTierUpdates(tx, updates);
    return { skipped: false, upgraded, downgraded, unchanged };
  }, { isolationLevel: "Serializable", timeout: 120_000 }), {
    onRetry: ({ attempt, code }) => console.warn(JSON.stringify({ event: "creator_tier_retry", attempt, code })),
  });

  if (result.skipped) {
    console.log(JSON.stringify({ event: "creator_tier_calculation", skipped: true, reason: "already_running", durationMs: Date.now() - startedAt }));
    return;
  }
  console.log(JSON.stringify({ event: "creator_tier_calculation", ...result, durationMs: Date.now() - startedAt }));
}

main()
  .catch((error) => {
    console.error("TIER CALC FAILED:", error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
