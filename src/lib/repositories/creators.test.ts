/**
 * creators.test.ts (I8) — featured-creator rotation (pure) + the platinum
 * spotlight query (live DB).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/lib/db";
import { getFeaturedCreators, rotateByDay } from "./creators";

const P = "rail-i8-c-";

const mk = (suffix: string, activityTier: string) =>
  db.user.create({
    data: {
      email: `${P}${suffix}@test.byte`,
      name: suffix,
      role: "user", creatorEnabled: true,
      instagramHandle: `${P}${suffix}`.slice(0, 30),
      activityTier,
      isActive: true,
    },
    select: { id: true, instagramHandle: true },
  });

beforeAll(async () => {
  await db.user.deleteMany({ where: { email: { startsWith: P } } });
});
afterAll(async () => {
  await db.user.deleteMany({ where: { email: { startsWith: P } } });
});

describe("I8 — rotateByDay", () => {
  it("returns the full list when shorter than the limit", () => {
    expect(rotateByDay([1, 2, 3], "2026-06-01", 6)).toEqual([1, 2, 3]);
  });
  it("rotates deterministically and slices to the limit", () => {
    const list = [1, 2, 3, 4, 5, 6, 7, 8];
    const a = rotateByDay(list, "2026-06-01", 3);
    const b = rotateByDay(list, "2026-06-01", 3);
    expect(a).toEqual(b);
    expect(a).toHaveLength(3);
    // rotation preserves the elements
    expect(new Set(a).size).toBe(3);
    for (const x of a) expect(list).toContain(x);
  });
});

describe("I8 — getFeaturedCreators (live DB)", () => {
  it("22. returns only PLATINUM creators", async () => {
    const plat = await mk("plat", "platinum");
    await mk("goldguy", "gold");
    const featured = await getFeaturedCreators(6);
    const ids = featured.map((c) => c.id);
    expect(ids).toContain(plat.id);
    // no non-platinum fixture leaks in
    const goldIds = (await db.user.findMany({ where: { email: `${P}goldguy@test.byte` }, select: { id: true } })).map((u) => u.id);
    expect(ids.some((id) => goldIds.includes(id))).toBe(false);
  });
});
