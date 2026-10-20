/**
 * aggregate-analytics.mjs (I4) — roll raw PageView rows into PageViewDaily.
 *
 * For every COMPLETED day (strictly before today) it computes views,
 * uniqueVisitors and top referrers per (entityType, entityId) and upserts the
 * PageViewDaily row from all retained raw rows. Raw rows stay for 90 days so
 * late arrivals can be incorporated exactly; readers prefer the daily row
 * for any entity/day that has been rolled up. Today's rows remain live.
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
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const todayKey = utcDateKey(today);
  const cutoff = new Date(today.getTime() - RETAIN_DAYS * 86_400_000);
  const { rolled, purged } = await db.$transaction(async (tx) => {
    const rows = await tx.pageView.findMany({
      where: { date: { gte: cutoff, lt: today } },
      select: { entityType: true, entityId: true, date: true, sessionHash: true, referrer: true },
    });

    const groups = new Map();
    for (const r of rows) {
      const day = utcDateKey(r.date);
      if (day >= todayKey) continue;
      const key = `${r.entityType}|${r.entityId}|${day}`;
      const list = groups.get(key) ?? [];
      list.push(r);
      groups.set(key, list);
    }

    for (const [key, list] of groups) {
      const [entityType, entityId, day] = key.split("|");
      const sessions = new Set(list.map((r) => r.sessionHash));
      const refs = new Map();
      for (const r of list) {
        const domain = r.referrer?.trim() || "direct";
        refs.set(domain, (refs.get(domain) ?? 0) + 1);
      }
      const topReferrers = [...refs.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([domain, count]) => ({ domain, count }));
      const date = new Date(`${day}T00:00:00.000Z`);

      await tx.pageViewDaily.upsert({
        where: { entityType_entityId_date: { entityType, entityId, date } },
        create: { entityType, entityId, date, views: list.length, uniqueVisitors: sessions.size, topReferrers },
        update: { views: list.length, uniqueVisitors: sessions.size, topReferrers },
      });
    }

    // Keep raw rows for a bounded correction window, then retain only daily
    // aggregates. Re-running the job rebuilds rather than increments totals.
    const purged = await tx.pageView.deleteMany({ where: { date: { lt: cutoff } } });
    return { rolled: groups.size, purged };
  }, { isolationLevel: "Serializable", timeout: 120_000 });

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
