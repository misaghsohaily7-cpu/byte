import { db } from "@/lib/db";
import { utcDateKey } from "@/lib/analytics/track";
import { withMemoryCache } from "@/lib/memory-cache";

/**
 * creators.ts (I8) — public creator listings. `getFeaturedCreators` returns
 * PLATINUM creators for the homepage spotlight, rotated by UTC day so the
 * spotlight changes daily without a shuffle query.
 */

export type FeaturedCreator = {
  id: string;
  name: string | null;
  instagramHandle: string;
  avatar: string | null;
  specialty: string | null;
  instagramFollowers: number | null;
};

/** Deterministic daily rotation (pure). */
export function rotateByDay<T>(list: readonly T[], dayKey: string, limit: number): T[] {
  if (list.length <= limit) return [...list];
  let hash = 0;
  for (const ch of dayKey) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const offset = hash % list.length;
  const rotated = [...list.slice(offset), ...list.slice(0, offset)];
  return rotated.slice(0, limit);
}

export async function getFeaturedCreators(limit = 6, now: Date = new Date()): Promise<FeaturedCreator[]> {
  const dayKey = utcDateKey(now);
  return withMemoryCache(`featured-creators:${limit}:${dayKey}`, 120_000, async () => {
    const rows = await db.user.findMany({
      where: { creatorEnabled: true, activityTier: "platinum", isActive: true, instagramHandle: { not: null } },
      orderBy: [{ instagramFollowers: "desc" }, { createdAt: "asc" }],
      select: {
        id: true,
        name: true,
        instagramHandle: true,
        avatar: true,
        specialty: true,
        instagramFollowers: true,
      },
    });
    const creators = rows.map((r) => ({ ...r, instagramHandle: r.instagramHandle as string }));
    return rotateByDay(creators, dayKey, limit);
  });
}
