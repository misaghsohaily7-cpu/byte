/**
 * aggregate-analytics.mjs (I4) — roll raw PageView rows into PageViewDaily.
 *
 * Aggregation and referrer counts run in PostgreSQL so the process only
 * receives grouped rows, not every view in the 90-day correction window.
 * Re-running rebuilds the same totals from retained raw rows. A transaction
 * advisory lock prevents overlapping scheduled executions.
 *
 * Run: node scripts/aggregate-analytics.mjs
 */

import { randomUUID } from "node:crypto";
import { Prisma, PrismaClient } from "@prisma/client";
import { assembleRollups } from "./lib/analytics-rollup.mjs";
import { withSerializableRetry } from "./lib/serializable-retry.mjs";

const db = new PrismaClient({ log: ["error"] });
const RETAIN_DAYS = 90;
const INSERT_BATCH_SIZE = 250;
const DAY_MS = 86_400_000;

async function readGroupedViews(tx, cutoff, today) {
  const aggregates = await tx.$queryRaw`
    SELECT
      "entityType",
      "entityId",
      "date",
      COUNT(*)::integer AS "views",
      COUNT(DISTINCT "sessionHash")::integer AS "uniqueVisitors"
    FROM "PageView"
    WHERE "date" >= ${cutoff} AND "date" < ${today}
    GROUP BY "entityType", "entityId", "date"
  `;

  const referrers = await tx.$queryRaw`
    SELECT
      "entityType",
      "entityId",
      "date",
      COALESCE(NULLIF(BTRIM("referrer"), ''), 'direct') AS "domain",
      COUNT(*)::integer AS "count"
    FROM "PageView"
    WHERE "date" >= ${cutoff} AND "date" < ${today}
    GROUP BY "entityType", "entityId", "date", COALESCE(NULLIF(BTRIM("referrer"), ''), 'direct')
  `;

  return assembleRollups(aggregates, referrers);
}

async function upsertRollups(tx, rows) {
  for (let offset = 0; offset < rows.length; offset += INSERT_BATCH_SIZE) {
    const batch = rows.slice(offset, offset + INSERT_BATCH_SIZE);
    const values = batch.map((row) => Prisma.sql`(
      ${randomUUID()},
      ${row.entityType},
      ${row.entityId},
      ${row.date}::date,
      ${row.views},
      ${row.uniqueVisitors},
      ${JSON.stringify(row.topReferrers)}::jsonb
    )`);

    await tx.$executeRaw(Prisma.sql`
      INSERT INTO "PageViewDaily"
        ("id", "entityType", "entityId", "date", "views", "uniqueVisitors", "topReferrers")
      VALUES ${Prisma.join(values)}
      ON CONFLICT ("entityType", "entityId", "date") DO UPDATE SET
        "views" = EXCLUDED."views",
        "uniqueVisitors" = EXCLUDED."uniqueVisitors",
        "topReferrers" = EXCLUDED."topReferrers"
    `);
  }
}

async function main() {
  const startedAt = Date.now();
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const cutoff = new Date(today.getTime() - RETAIN_DAYS * DAY_MS);

  const result = await withSerializableRetry(() => db.$transaction(async (tx) => {
    const [lock] = await tx.$queryRaw`
      SELECT pg_try_advisory_xact_lock(hashtext('byte.analytics-rollup')) AS "locked"
    `;
    if (!lock?.locked) return { skipped: true, rolled: 0, purged: 0 };

    const rollups = await readGroupedViews(tx, cutoff, today);
    await upsertRollups(tx, rollups);

    // Retain raw rows for the correction window; older totals live in the
    // daily table. Reruns rebuild current rollups instead of incrementing.
    const purged = await tx.pageView.deleteMany({ where: { date: { lt: cutoff } } });
    return { skipped: false, rolled: rollups.length, purged: purged.count };
  }, { isolationLevel: "Serializable", timeout: 120_000 }), {
    onRetry: ({ attempt, code }) => console.warn(JSON.stringify({ event: "analytics_rollup_retry", attempt, code })),
  });

  if (result.skipped) {
    console.log(JSON.stringify({ event: "analytics_rollup", skipped: true, reason: "already_running", durationMs: Date.now() - startedAt }));
    return;
  }
  console.log(JSON.stringify({
    event: "analytics_rollup",
    rolledGroups: result.rolled,
    purgedRawRows: result.purged,
    retainDays: RETAIN_DAYS,
    durationMs: Date.now() - startedAt,
  }));
}

main()
  .catch((error) => {
    console.error("AGGREGATE FAILED:", error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
