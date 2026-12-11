import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  getFollowerCount,
  getFollowSummary,
  toggleFollow,
  unfollowTarget,
} from "@/lib/repositories/follows";

const PREFIX = "rail-p4b-follows-";

let followerAId = "";
let followerBId = "";
let creatorId = "";
let creatorHandle = "rail_p4b_creator_follow";
let inactiveCreatorId = "";
let plainUserId = "";
let approvedPartnerId = "";
let approvedPartnerSlug = `${PREFIX}approved-brand`;
let pendingPartnerId = "";

beforeAll(async () => {
  await db.follow.deleteMany({
    where: {
      follower: { email: { startsWith: PREFIX } },
    },
  });
  await db.partner.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await db.user.deleteMany({ where: { email: { startsWith: PREFIX } } });

  const [followerA, followerB, creator, inactiveCreator, plainUser, partnerOwnerA, partnerOwnerB] =
    await Promise.all([
      db.user.create({
        data: { email: `${PREFIX}fa@test.byte`, name: "Follower A", role: "user" },
        select: { id: true },
      }),
      db.user.create({
        data: { email: `${PREFIX}fb@test.byte`, name: "Follower B", role: "user" },
        select: { id: true },
      }),
      db.user.create({
        data: {
          email: `${PREFIX}creator@test.byte`,
          name: "Active Creator",
          role: "user",
          creatorEnabled: true,
          isActive: true,
          instagramHandle: creatorHandle,
        },
        select: { id: true },
      }),
      db.user.create({
        data: {
          email: `${PREFIX}inactive@test.byte`,
          name: "Inactive Creator",
          role: "user",
          creatorEnabled: true,
          isActive: false,
          instagramHandle: "rail_p4b_inactive_creator",
        },
        select: { id: true },
      }),
      db.user.create({
        data: {
          email: `${PREFIX}plain@test.byte`,
          name: "Plain User",
          role: "user",
          creatorEnabled: false,
          isActive: true,
        },
        select: { id: true },
      }),
      db.user.create({
        data: {
          email: `${PREFIX}partner-approved@test.byte`,
          name: "Partner Owner A",
          role: "user",
          partner: {
            create: {
              businessName: "Approved Flour Mill",
              slug: approvedPartnerSlug,
              status: "approved",
            },
          },
        },
        select: { id: true, partner: { select: { id: true } } },
      }),
      db.user.create({
        data: {
          email: `${PREFIX}partner-pending@test.byte`,
          name: "Partner Owner B",
          role: "user",
          partner: {
            create: {
              businessName: "Pending Mill",
              slug: `${PREFIX}pending-brand`,
              status: "pending",
            },
          },
        },
        select: { id: true, partner: { select: { id: true } } },
      }),
    ]);

  followerAId = followerA.id;
  followerBId = followerB.id;
  creatorId = creator.id;
  inactiveCreatorId = inactiveCreator.id;
  plainUserId = plainUser.id;
  approvedPartnerId = partnerOwnerA.partner!.id;
  pendingPartnerId = partnerOwnerB.partner!.id;
});

afterAll(async () => {
  await db.follow.deleteMany({
    where: {
      follower: { email: { startsWith: PREFIX } },
    },
  });
  await db.partner.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await db.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
});

describe("follows repository (live DB)", () => {
  it("toggles follow state on a creator by id or instagramHandle with canonical counts", async () => {
    expect(await getFollowerCount("creator", creatorId)).toBe(0);

    const first = await toggleFollow(followerAId, "creator", creatorId);
    expect(first).toEqual({ ok: true, following: true, count: 1, targetId: creatorId });

    // Second follower using handle resolves to the same canonical creatorId
    const second = await toggleFollow(followerBId, "creator", creatorHandle);
    expect(second).toEqual({ ok: true, following: true, count: 2, targetId: creatorId });

    const summaryA = await getFollowSummary("creator", creatorId, followerAId);
    expect(summaryA).toEqual({ targetId: creatorId, count: 2, following: true });

    const guestSummary = await getFollowSummary("creator", creatorHandle, null);
    expect(guestSummary).toEqual({ targetId: creatorId, count: 2, following: false });

    // Toggle off
    const unfollowed = await toggleFollow(followerAId, "creator", creatorId);
    expect(unfollowed).toEqual({ ok: true, following: false, count: 1, targetId: creatorId });

    // Explicit unfollow is idempotent
    const explicit = await unfollowTarget(followerBId, "creator", creatorId);
    expect(explicit).toEqual({ ok: true, following: false, count: 0, targetId: creatorId });
    const explicitAgain = await unfollowTarget(followerBId, "creator", creatorId);
    expect(explicitAgain).toEqual({ ok: true, following: false, count: 0, targetId: creatorId });
  });

  it("blocks self-follow on creator and rejects non-creator or inactive creator targets", async () => {
    expect(await toggleFollow(creatorId, "creator", creatorId)).toEqual({
      ok: false,
      error: "cannot_follow_self",
    });
    expect(await toggleFollow(followerAId, "creator", inactiveCreatorId)).toEqual({
      ok: false,
      error: "target_not_found",
    });
    expect(await toggleFollow(followerAId, "creator", plainUserId)).toEqual({
      ok: false,
      error: "target_not_found",
    });
    expect(await toggleFollow(followerAId, "creator", "nonexistent-id")).toEqual({
      ok: false,
      error: "target_not_found",
    });
  });

  it("follows approved partners by slug or id and rejects pending partners", async () => {
    const followed = await toggleFollow(followerAId, "partner", approvedPartnerSlug);
    expect(followed).toEqual({
      ok: true,
      following: true,
      count: 1,
      targetId: approvedPartnerId,
    });

    const summaryById = await getFollowSummary("partner", approvedPartnerId, followerAId);
    expect(summaryById).toEqual({
      targetId: approvedPartnerId,
      count: 1,
      following: true,
    });

    // Reject pending partner
    expect(await toggleFollow(followerAId, "partner", pendingPartnerId)).toEqual({
      ok: false,
      error: "target_not_found",
    });

    // Toggle off via id
    const off = await toggleFollow(followerAId, "partner", approvedPartnerId);
    expect(off).toEqual({
      ok: true,
      following: false,
      count: 0,
      targetId: approvedPartnerId,
    });
  });
});
