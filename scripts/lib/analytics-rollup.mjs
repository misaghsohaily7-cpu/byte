/** Stable UTC keys for PostgreSQL DATE values returned as JavaScript Dates. */
export function utcDateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
    .toISOString()
    .slice(0, 10);
}

function groupKey(row) {
  return `${row.entityType}\u0000${row.entityId}\u0000${utcDateKey(row.date)}`;
}

/** Join DB-side aggregate and referrer groups without materializing raw views. */
export function assembleRollups(aggregateRows, referrerRows) {
  const refsByGroup = new Map();
  for (const row of referrerRows) {
    const key = groupKey(row);
    const refs = refsByGroup.get(key) ?? [];
    refs.push({ domain: row.domain, count: Number(row.count) });
    refsByGroup.set(key, refs);
  }

  return aggregateRows.map((row) => ({
    entityType: row.entityType,
    entityId: row.entityId,
    // Keep PostgreSQL DATE values timezone-free in the write path. Passing a
    // JS Date to raw SQL can cast through the server timezone at UTC midnight.
    date: utcDateKey(row.date),
    views: Number(row.views),
    uniqueVisitors: Number(row.uniqueVisitors),
    topReferrers: (refsByGroup.get(groupKey(row)) ?? [])
      .sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain)),
  }));
}
