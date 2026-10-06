/**
 * aggregate-analytics.mjs (I4) — roll raw PageView rows into PageViewDaily.
 *
 * For every COMPLETED day (strictly before today) it computes views,
 * uniqueVisitors and top referrers per (entityType, entityId) and upserts the
 * PageViewDaily row, then deletes that day's raw rows. Deleting on rollup is
 * deliberate: it makes raw and daily NON-OVERLAPPING so reads can sum the two
 * without double counting. Today's raw rows are left for the live beacon.
 *
 * A 90-day purge of any lingering raw rows runs as a safety net.
 *
 * Run: node scripts/aggregate-analytics.mjs
 */

import { PrismaClient } from "@prisma/client";

const db = new PrismaClient({ log: ["error"] });
const RETAIN_DAYS = 90;

function utcDateKey(d) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
    .toISOString()
    .slice(0, 10);
}

async function main() {
  const todayKey = utcDateKey(new Date());

  const rows = await db.pageView.findMany({
    select: { id: true, entityType: true, entityId: true, date: true, sessionHash: true, referrer: true },
  });

  const groups = new Map();
  for (const r of rows) {
    const day = utcDateKey(r.date);
    if (day >= todayKey) continue; // today is still live
    const key = `${r.entityType}|${r.entityId}|${day}`;
    const list = groups.get(key) ?? [];
    list.push(r);
    groups.set(key, list);
  }

  let rolled = 0;
  for (const [key, list] of groups) {
    const [entityType, entityId, day] = key.split("|");
    const sessions = new Set(list.map((r) => r.sessionHash));
    const refs = new Map();
    for (const r of list) {
      const domain = r.referrer?.trim() || "direct";
      refs.set(domain, (refs.get(domain) ?? 0) + 1);
    }
    const topReferrers = [...refs.entries()]
      .map(([domain, count]) => ({ domain, count }))
      .sort((a, b) => b.count - a.count);
    const date = new Date(`${day}T00:00:00.000Z`);

    await db.pageViewDaily.upsert({
      where: { entityType_entityId_date: { entityType, entityId, date } },
      create: { entityType, entityId, date, views: list.length, uniqueVisitors: sessions.size, topReferrers },
      update: { views: list.length, uniqueVisitors: sessions.size, topReferrers },
    });
    await db.pageView.deleteMany({ where: { id: { in: list.map((r) => r.id) } } });
    rolled += 1;
  }

  const cutoff = new Date(Date.now() - RETAIN_DAYS * 86_400_000);
  const purged = await db.pageView.deleteMany({ where: { date: { lt: cutoff } } });

  console.log(
    `analytics: rolled up ${rolled} day-group${rolled === 1 ? "" : "s"}; purged ${purged.count} raw row(s) older than ${RETAIN_DAYS}d`,
  );
}

main()
  .catch((e) => {
    console.error("AGGREGATE FAILED:", e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
