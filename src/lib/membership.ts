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
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getLiveUser, isAdminRole, sessionVersionMatches } from "@/lib/repositories/users";
import { findActiveSubscription } from "@/lib/repositories/payments";

export interface Viewer {
  userId: string | null;
  /** may open PRO content (admin role or active member) */
  unlocked: boolean;
  /** why — for honest admin surfaces / debugging, never rendered publicly */
  via: "admin" | "member" | "anonymous" | "user";
}

export async function resolveViewer(): Promise<Viewer> {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id ?? null;
  if (!userId) return { userId: null, unlocked: false, via: "anonymous" };

  const live = await getLiveUser(userId);
  if (!live) return { userId: null, unlocked: false, via: "anonymous" };

  // A revoked JWT must not keep access to paid content just because its
  // subscription is still active. Apply the same live session-version gate
  // used by sensitive APIs before resolving any elevated viewer access.
  if (!sessionVersionMatches(session?.user?.sver, live)) {
    return { userId: null, unlocked: false, via: "anonymous" };
  }

  if (isAdminRole(live.role)) {
    return { userId, unlocked: true, via: "admin" };
  }

  const subscription = await findActiveSubscription(userId);
  return subscription
    ? { userId, unlocked: true, via: "member" }
    : { userId, unlocked: false, via: "user" };
}
