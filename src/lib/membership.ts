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
import { getLiveUser, isAdminRole, sessionVersionMatches } from "@/lib/repositories/users";
import { findActiveSubscription } from "@/lib/repositories/payments";
import { createClubEntitlementSnapshot, createInitialClubPolicy } from "@/lib/club-policy";
import type { ContentAccessLevel } from "@/data/types";

export interface Viewer {
  userId: string | null;
  accessLevel: ContentAccessLevel;
  /** Frozen tool/feature entitlements for the currently active purchased term. */
  entitlementSnapshot: unknown | null;
  /** Backward-compatible membership indicator for existing UI surfaces. */
  unlocked: boolean;
  /** why — for honest admin surfaces / debugging, never rendered publicly */
  via: "admin" | "member" | "anonymous" | "user";
}

async function resolveViewerUncached(): Promise<Viewer> {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id ?? null;
  if (!userId) return { userId: null, accessLevel: "public", entitlementSnapshot: null, unlocked: false, via: "anonymous" };

  const live = await getLiveUser(userId);
  if (!live) return { userId: null, accessLevel: "public", entitlementSnapshot: null, unlocked: false, via: "anonymous" };

  // A revoked JWT must not keep access to paid content just because its
  // subscription is still active. Apply the same live session-version gate
  // used by sensitive APIs before resolving any elevated viewer access.
  if (!sessionVersionMatches(session?.user?.sver, live)) {
    return { userId: null, accessLevel: "public", entitlementSnapshot: null, unlocked: false, via: "anonymous" };
  }

  if (isAdminRole(live.role)) {
    return { userId, accessLevel: "pro", entitlementSnapshot: null, unlocked: true, via: "admin" };
  }

  const subscription = await findActiveSubscription(userId);
  return subscription
    ? {
        userId,
        accessLevel: subscription.plan.accessLevel === "pro" ? "pro" : "club",
        entitlementSnapshot: subscription.periods?.[0]?.entitlementSnapshot
          ?? subscription.entitlementSnapshot
          // Existing memberships predate frozen snapshots. Grandfather them
          // using shipped defaults, while current emergency disables remain effective.
          ?? createClubEntitlementSnapshot(createInitialClubPolicy(), subscription.plan.accessLevel),
        unlocked: true,
        via: "member",
      }
    : { userId, accessLevel: "public", entitlementSnapshot: null, unlocked: false, via: "user" };
}

/** Per-render deduplicated viewer resolution (safe across requests and unit tests). */
export const resolveViewer = cache(resolveViewerUncached);
