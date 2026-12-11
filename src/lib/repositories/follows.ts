import { db } from "@/lib/db";

/**
 * On-platform Follow repository (Phase 4B).
 *
 * The ONLY module allowed to touch the Follow table.
 * Canonical `targetId` stored in the DB:
 *   - targetType = "creator" → `User.id` (verified active creatorEnabled user;
 *     accepts either `User.id` or `User.instagramHandle` as input and resolves
 *     to canonical `User.id`)
 *   - targetType = "partner" → `Partner.id` (verified approved partner;
 *     accepts either `Partner.id` or `Partner.slug` as input and resolves
 *     to canonical `Partner.id`)
 */

export const FOLLOW_TARGET_TYPES = ["creator", "partner"] as const;
export type FollowTargetType = (typeof FOLLOW_TARGET_TYPES)[number];

export function isFollowTargetType(value: string): value is FollowTargetType {
  return (FOLLOW_TARGET_TYPES as readonly string[]).includes(value);
}

export type FollowSummary = {
  targetId: string;
  count: number;
  following: boolean;
};

export type ToggleFollowResult =
  | { ok: true; following: boolean; count: number; targetId: string }
  | { ok: false; error: "target_not_found" | "cannot_follow_self" };

export type UnfollowResult =
  | { ok: true; following: false; count: number; targetId: string }
  | { ok: false; error: "target_not_found" };

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

/**
 * Verify that the requested creator or partner exists and is publicly
 * followable, returning its canonical immutable primary key.
 */
export async function resolveFollowTarget(
  targetType: FollowTargetType,
  rawTargetId: string,
): Promise<{ canonicalId: string } | null> {
  const trimmed = rawTargetId.trim();
  if (!trimmed || trimmed.length > 80) return null;

  if (targetType === "creator") {
    const creator = await db.user.findFirst({
      where: {
        OR: [{ id: trimmed }, { instagramHandle: trimmed.toLowerCase() }],
        creatorEnabled: true,
        isActive: true,
      },
      select: { id: true },
    });
    return creator ? { canonicalId: creator.id } : null;
  }

  const partner = await db.partner.findFirst({
    where: {
      OR: [{ id: trimmed }, { slug: trimmed }],
      status: "approved",
    },
    select: { id: true },
  });
  return partner ? { canonicalId: partner.id } : null;
}

/**
 * Return follower count and whether `viewerUserId` currently follows the
 * target. Returns `null` when the target does not exist or is not public.
 */
export async function getFollowSummary(
  targetType: FollowTargetType,
  targetId: string,
  viewerUserId?: string | null,
): Promise<FollowSummary | null> {
  const target = await resolveFollowTarget(targetType, targetId);
  if (!target) return null;

  const [count, existing] = await Promise.all([
    db.follow.count({
      where: { targetType, targetId: target.canonicalId },
    }),
    viewerUserId
      ? db.follow.findUnique({
          where: {
            followerId_targetType_targetId: {
              followerId: viewerUserId,
              targetType,
              targetId: target.canonicalId,
            },
          },
          select: { id: true },
        })
      : Promise.resolve(null),
  ]);

  return {
    targetId: target.canonicalId,
    count,
    following: !!existing,
  };
}

/** Convenience helper for ISR profile pages (no session lookup). */
export async function getFollowerCount(
  targetType: FollowTargetType,
  targetId: string,
): Promise<number> {
  const summary = await getFollowSummary(targetType, targetId);
  return summary?.count ?? 0;
}

/**
 * Toggle follow state for `(followerId, targetType, targetId)`.
 * Uses the `[followerId, targetType, targetId]` unique index and handles
 * concurrent duplicate inserts idempotently.
 */
export async function toggleFollow(
  followerId: string,
  targetType: FollowTargetType,
  targetId: string,
): Promise<ToggleFollowResult> {
  const target = await resolveFollowTarget(targetType, targetId);
  if (!target) return { ok: false, error: "target_not_found" };

  if (targetType === "creator" && target.canonicalId === followerId) {
    return { ok: false, error: "cannot_follow_self" };
  }

  const existing = await db.follow.findUnique({
    where: {
      followerId_targetType_targetId: {
        followerId,
        targetType,
        targetId: target.canonicalId,
      },
    },
    select: { id: true },
  });

  let following: boolean;
  if (existing) {
    await db.follow.deleteMany({
      where: {
        followerId,
        targetType,
        targetId: target.canonicalId,
      },
    });
    following = false;
  } else {
    try {
      await db.follow.create({
        data: {
          followerId,
          targetType,
          targetId: target.canonicalId,
        },
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }
    following = true;
  }

  const count = await db.follow.count({
    where: { targetType, targetId: target.canonicalId },
  });

  return {
    ok: true,
    following,
    count,
    targetId: target.canonicalId,
  };
}

/** Idempotent explicit unfollow (used by DELETE /api/follows). */
export async function unfollowTarget(
  followerId: string,
  targetType: FollowTargetType,
  targetId: string,
): Promise<UnfollowResult> {
  const target = await resolveFollowTarget(targetType, targetId);
  if (!target) return { ok: false, error: "target_not_found" };

  await db.follow.deleteMany({
    where: {
      followerId,
      targetType,
      targetId: target.canonicalId,
    },
  });

  const count = await db.follow.count({
    where: { targetType, targetId: target.canonicalId },
  });

  return {
    ok: true,
    following: false,
    count,
    targetId: target.canonicalId,
  };
}
