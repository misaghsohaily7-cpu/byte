import { describe, expect, it } from "vitest";
import { assembleRollups, utcDateKey } from "../../scripts/lib/analytics-rollup.mjs";

describe("analytics rollup projection", () => {
  it("normalizes PostgreSQL date values to UTC day keys", () => {
    expect(utcDateKey(new Date("2026-10-21T00:00:00.000Z"))).toBe("2026-10-21");
  });

  it("joins grouped referrers by entity and day and preserves count ordering", () => {
    const rows = assembleRollups([
      {
        entityType: "recipe",
        entityId: "recipe-1",
        date: new Date("2026-10-21T00:00:00.000Z"),
        views: 11,
        uniqueVisitors: 8,
      },
      {
        entityType: "recipe",
        entityId: "recipe-2",
        date: new Date("2026-10-21T00:00:00.000Z"),
        views: 2,
        uniqueVisitors: 2,
      },
    ], [
      { entityType: "recipe", entityId: "recipe-1", date: new Date("2026-10-21T00:00:00.000Z"), domain: "direct", count: BigInt(4) },
      { entityType: "recipe", entityId: "recipe-1", date: new Date("2026-10-21T00:00:00.000Z"), domain: "example.com", count: BigInt(4) },
      { entityType: "recipe", entityId: "recipe-1", date: new Date("2026-10-21T00:00:00.000Z"), domain: "social.test", count: BigInt(3) },
    ]);

    expect(rows[0]).toMatchObject({
      date: "2026-10-21",
      views: 11,
      uniqueVisitors: 8,
      topReferrers: [
        { domain: "direct", count: 4 },
        { domain: "example.com", count: 4 },
        { domain: "social.test", count: 3 },
      ],
    });
    expect(rows[1].topReferrers).toEqual([]);
  });
});
