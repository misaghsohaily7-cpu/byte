/**
 * BYTE CLUB — viewer access resolution (R5b Phase 3).
 *
 * THE GATING DECISION POINT. One place answers "may this viewer see
 * PRO content?" — the architecture-review rule: authorization happens
 * SERVER-SIDE (the data layer strips gated fields), never by hiding
 * DOM in the browser.
 *
 * Resolution order (owner spec):
 *   1. admin role            → unlocked (always)
 *   2. active subscription   → unlocked
 *      active = status "active" AND (expiresAt NULL | expiresAt > now)
 *      → expiry respected: a past expiresAt locks again automatically
 *   3. everyone else (anonymous incl.) → locked
 *
 * Cost: ≤2 queries per request (live user + subscription), and only
 * when gating is ON — the layout skips this entirely while OFF.
 */
import { cache } from "react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { readBearerFromNextHeaders, verifyMobileAccessToken } from "@/lib/mobile-auth";
import { getLiveUser, isAdminRole, sessionVersionMatches } from "@/lib/repositories/users";
import { findActiveSubscription } from "@/lib/repositories/payments";
import { membershipCodeFor } from "@/lib/account-identity";
import { createClubEntitlementSnapshot, createInitialClubPolicy } from "@/lib/club-policy";
import type { ContentAccessLevel } from "@/data/types";

export interface Viewer {
  userId: string | null;
  accessLevel: ContentAccessLevel;
  /** Active subscription id & unique pass code (PRO-XXXX / LAB-XXXX) when subscribed. */
  subscriptionId?: string | null;
  membershipCode?: string | null;
  expiresAt?: string | null;
  /** Frozen tool/feature entitlements for the currently active purchased term. */
  entitlementSnapshot: unknown | null;
  /** Backward-compatible membership indicator for existing UI surfaces. */
  unlocked: boolean;
  /** why — for honest admin surfaces / debugging, never rendered publicly */
  via: "admin" | "member" | "anonymous" | "user";
}

async function resolveViewerUncached(): Promise<Viewer> {
  let userId: string | null = null;
  let tokenSver: number | undefined;

  const bearer = await readBearerFromNextHeaders();
  if (bearer.present) {
    const verified = await verifyMobileAccessToken(bearer.token);
    if (!verified.ok) {
      return { userId: null, accessLevel: "public", entitlementSnapshot: null, unlocked: false, via: "anonymous" };
    }
    userId = verified.userId;
    tokenSver = verified.sver;
  } else {
    const session = await getServerSession(authOptions).catch(() => null);
    userId = session?.user?.id ?? null;
    tokenSver = session?.user?.sver;
  }

  if (!userId) return { userId: null, accessLevel: "public", entitlementSnapshot: null, unlocked: false, via: "anonymous" };

  const live = await getLiveUser(userId);
  if (!live) return { userId: null, accessLevel: "public", entitlementSnapshot: null, unlocked: false, via: "anonymous" };

  // A revoked JWT must not keep access to paid content just because its
  // subscription is still active. Apply the same live session-version gate
  // used by sensitive APIs before resolving any elevated viewer access.
  if (!sessionVersionMatches(tokenSver, live)) {
    return { userId: null, accessLevel: "public", entitlementSnapshot: null, unlocked: false, via: "anonymous" };
  }

  if (isAdminRole(live.role)) {
    return {
      userId,
      accessLevel: "pro",
      subscriptionId: null,
      membershipCode: null,
      expiresAt: null,
      entitlementSnapshot: null,
      unlocked: true,
      via: "admin",
    };
  }

  const subscription = await findActiveSubscription(userId);
  if (!subscription) {
    return {
      userId,
      accessLevel: "public",
      subscriptionId: null,
      membershipCode: null,
      expiresAt: null,
      entitlementSnapshot: null,
      unlocked: false,
      via: "user",
    };
  }
  const resolvedLevel: ContentAccessLevel =
    subscription.plan.accessLevel === "pro" ? "pro" : "club";
  return {
    userId,
    accessLevel: resolvedLevel,
    subscriptionId: subscription.id,
    membershipCode:
      (subscription as { membershipCode?: string | null }).membershipCode ??
      membershipCodeFor({
        subscriptionId: subscription.id,
        accessLevel: resolvedLevel,
      }),
    expiresAt: subscription.expiresAt ? subscription.expiresAt.toISOString() : null,
    entitlementSnapshot:
      subscription.periods?.[0]?.entitlementSnapshot
      ?? subscription.entitlementSnapshot
      // Existing memberships predate frozen snapshots. Grandfather them
      // using shipped defaults, while current emergency disables remain effective.
      ?? createClubEntitlementSnapshot(createInitialClubPolicy(), subscription.plan.accessLevel),
    unlocked: true,
    via: "member",
  };
}

/** Per-render deduplicated viewer resolution (safe across requests and unit tests). */
export const resolveViewer = cache(resolveViewerUncached);
