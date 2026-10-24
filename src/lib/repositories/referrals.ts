import { db } from "@/lib/db";
import {
  generateInviteCode,
  isValidInviteCode,
  normalizeInviteCode,
} from "@/lib/referral/generate-invite-code";
import { referralTier, type ReferralTier } from "@/lib/referral/referral-tiers";

/**
 * referrals.ts (I7) — the ONLY module touching referral state. First referrer
 * only (no multi-level); idle code columns on User, one index on referredBy.
 */

export const DAILY_REFERRAL_LIMIT = 20;

export type ReferrerPublic = {
  id: string;
  name: string | null;
  instagramHandle: string | null;
  instagramFollowers: number | null;
  avatar: string | null;
};

/**
 * Get (or lazily create) the caller's invite code. ONLY a verified influencer
 * (Level 3) may hold a code — this is the anti-abuse gate.
 */
export async function getOrCreateInviteCode(userId: string): Promise<string | null> {
  const u = await db.user.findUnique({
    where: { id: userId },
    select: { creatorEnabled: true, isVerified: true, inviteCode: true },
  });
  if (!u || !u.creatorEnabled || !u.isVerified) return null;
  if (u.inviteCode) return u.inviteCode;

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateInviteCode();
    try {
      await db.user.update({ where: { id: userId }, data: { inviteCode: code } });
      return code;
    } catch {
      /* unique collision (astronomically rare) — retry */
    }
  }
  return null;
}

/** Resolve a verified referrer by code (invalid/unverified → null). */
export async function findReferrerByCode(code: string): Promise<ReferrerPublic | null> {
  const normalized = normalizeInviteCode(code);
  if (!isValidInviteCode(normalized)) return null;
  const u = await db.user.findFirst({
    where: { inviteCode: normalized, creatorEnabled: true, isVerified: true, isActive: true },
    select: { id: true, name: true, instagramHandle: true, instagramFollowers: true, avatar: true },
  });
  return u;
}

/** Successful referrals = invited users whose first recipe got approved. */
export async function countSuccessfulReferrals(influencerId: string): Promise<number> {
  return db.user.count({ where: { referredBy: influencerId, firstRecipeApprovedAt: { not: null } } });
}

/** Referrals attributed TODAY (UTC) — the daily abuse cap. */
export async function countReferralsToday(influencerId: string): Promise<number> {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  return db.user.count({ where: { referredBy: influencerId, referredAt: { gte: start } } });
}

export async function canReferToday(influencerId: string): Promise<boolean> {
  return (await countReferralsToday(influencerId)) < DAILY_REFERRAL_LIMIT;
}

/**
 * Mark a referral successful — sets firstRecipeApprovedAt ONCE (the friend's
 * first recipe was approved). No-op when the user was not referred or was
 * already marked.
 */
export async function markReferralSuccess(userId: string): Promise<boolean> {
  const u = await db.user.findUnique({
    where: { id: userId },
    select: { referredBy: true, firstRecipeApprovedAt: true },
  });
  if (!u || !u.referredBy || u.firstRecipeApprovedAt) return false;
  await db.user.update({ where: { id: userId }, data: { firstRecipeApprovedAt: new Date() } });
  return true;
}

export type ReferralListItem = {
  user: { id: string; name: string | null; instagramHandle: string | null; avatar: string | null };
  joinedAt: string | null;
  firstRecipeApprovedAt: string | null;
  status: "pending" | "successful";
};

export type ReferralDashboard = {
  inviteCode: string | null;
  totalInvites: number;
  successfulInvites: number;
  pendingInvites: number;
  referrals: ReferralListItem[];
  tier: ReferralTier;
};

export async function getInfluencerReferrals(influencerId: string): Promise<ReferralDashboard> {
  const [invited, inviteCode] = await Promise.all([
    db.user.findMany({
      where: { referredBy: influencerId },
      orderBy: { referredAt: "desc" },
      select: {
        id: true,
        name: true,
        instagramHandle: true,
        avatar: true,
        referredAt: true,
        firstRecipeApprovedAt: true,
      },
    }),
    getOrCreateInviteCode(influencerId),
  ]);

  const referrals: ReferralListItem[] = invited.map((u) => ({
    user: {
      id: u.id,
      name: u.name,
      instagramHandle: u.instagramHandle,
      avatar: u.avatar,
    },
    joinedAt: u.referredAt ? u.referredAt.toISOString() : null,
    firstRecipeApprovedAt: u.firstRecipeApprovedAt ? u.firstRecipeApprovedAt.toISOString() : null,
    status: u.firstRecipeApprovedAt ? "successful" : "pending",
  }));

  const successfulInvites = referrals.filter((r) => r.status === "successful").length;

  return {
    inviteCode,
    totalInvites: referrals.length,
    successfulInvites,
    pendingInvites: referrals.length - successfulInvites,
    referrals,
    tier: referralTier(successfulInvites),
  };
}

/** Public tier for the creator profile badge (successful count → tier). */
export async function getReferralTier(influencerId: string): Promise<ReferralTier> {
  return referralTier(await countSuccessfulReferrals(influencerId));
}
