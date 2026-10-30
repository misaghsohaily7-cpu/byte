import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  getLiveUser,
  isPanelRole,
  isAdminRole,
  sessionVersionMatches,
} from "@/lib/repositories/users";

/**
 * Admin API guards — session identity + LIVE role from the DB.
 * The JWT role snapshot is never trusted (it can go stale after role edits).
 * Each guard costs 1 DB query — API calls, not renders.
 */

/** Resolve the LIVE role for the current session (null when anonymous). */
async function liveRole(): Promise<
  { userId: string; role: string; creatorEnabled: boolean; sver: number | undefined } | null
> {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) return null;
  if (session.user.usernameRequired) return null;
  const live = await getLiveUser(userId);
  if (!live) return null;
  if (!sessionVersionMatches(session?.user?.sver, live)) return null;
  return {
    userId,
    role: live.role,
    creatorEnabled: live.creatorEnabled || live.role === "influencer",
    sver: session?.user?.sver,
  };
}

/** A live admin role is necessary but insufficient: admin surfaces require
 * an enabled second factor and a non-revoked, verified admin login. */
export async function getAdminMfaStatus(
  userId: string,
  sessionId: string | null | undefined,
): Promise<"not_admin" | "session_required" | "verification_required" | "verified"> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { role: true, adminMfaEnabledAt: true } });
  if (!user || user.role !== "admin") return "not_admin";
  if (!sessionId) return "session_required";
  const active = await db.adminSession.findFirst({
    where: { id: sessionId, userId, revokedAt: null, expiresAt: { gt: new Date() } },
    select: { id: true, mfaVerifiedAt: true },
  });
  if (!active) return "session_required";
  // MFA is opt-in for admins. A valid, revocable admin session is sufficient
  // until the account enrolls; once enabled, the current session must verify.
  if (!user.adminMfaEnabledAt) return "verified";
  return active.mfaVerifiedAt ? "verified" : "verification_required";
}

async function adminMfaGate(userId: string, sessionId: string | null | undefined): Promise<NextResponse | null> {
  const status = await getAdminMfaStatus(userId, sessionId);
  if (status === "verified") return null;
  if (status === "not_admin") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return NextResponse.json(
    { error: status === "session_required" ? "admin_session_refresh_required" : "admin_mfa_required" },
    { status: 428 },
  );
}

export async function requirePanel(): Promise<
  { ok: true; userId: string } | { ok: false; res: NextResponse }
> {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) {
    return {
      ok: false,
      res: NextResponse.json({ error: "unauthorized" }, { status: 401 }),
    };
  }
  if (session?.user?.usernameRequired) {
    return { ok: false, res: NextResponse.json({ error: "username_required" }, { status: 428 }) };
  }
  const live = await getLiveUser(userId);
  // Site-wide administration is admin-only. Editors use the recipe-author
  // guards instead. R5a: a password reset kills stale sensitive sessions.
  // this session on every sensitive surface
  if (!live || !isAdminRole(live.role) || !sessionVersionMatches(session?.user?.sver, live)) {
    return {
      ok: false,
      res: NextResponse.json({ error: "forbidden" }, { status: 403 }),
    };
  }
  const mfaError = await adminMfaGate(userId, session?.user?.adminSessionId);
  if (mfaError) return { ok: false, res: mfaError };
  return { ok: true, userId };
}

/**
 * Admins, recipe editors and creator-enabled users may enter the recipe
 * authoring APIs. Every non-admin is author-scoped and cannot publish or
 * modify another author's recipe.
 */
export async function requirePanelOrCreator(): Promise<
  { ok: true; userId: string; role: string; isCreator: boolean; creatorOnly: boolean } | { ok: false; res: NextResponse }
> {
  const viewer = await liveRole();
  if (!viewer) {
    return { ok: false, res: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  }
  if (!isPanelRole(viewer.role) && !viewer.creatorEnabled) {
    return { ok: false, res: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  }
  if (isAdminRole(viewer.role)) {
    const session = await getServerSession(authOptions).catch(() => null);
    const mfaError = await adminMfaGate(viewer.userId, session?.user?.adminSessionId);
    if (mfaError) return { ok: false, res: mfaError };
  }
  return {
    ok: true,
    userId: viewer.userId,
    role: viewer.role,
    isCreator: viewer.creatorEnabled,
    creatorOnly: !isAdminRole(viewer.role),
  };
}

/**
 * Admins can manage every recipe. Editors and creators may manage only a
 * recipe they authored; foreign rows return 404 to avoid revealing them.
 */
export async function requireRecipeAuthor(recipeRef: string): Promise<
  { ok: true; userId: string; role: string; isCreator: boolean; creatorOnly: boolean } | { ok: false; res: NextResponse }
> {
  const viewer = await liveRole();
  if (!viewer) {
    return { ok: false, res: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  }
  if (isAdminRole(viewer.role)) {
    const session = await getServerSession(authOptions).catch(() => null);
    const mfaError = await adminMfaGate(viewer.userId, session?.user?.adminSessionId);
    if (mfaError) return { ok: false, res: mfaError };
    return { ok: true, userId: viewer.userId, role: viewer.role, isCreator: viewer.creatorEnabled, creatorOnly: false };
  }
  if (!isPanelRole(viewer.role) && !viewer.creatorEnabled) {
    return { ok: false, res: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  }
  /* the [id] segment may be an id OR a slug (the panel editors use both) */
  const recipe = await db.recipe.findFirst({
    where: { OR: [{ id: recipeRef }, { slug: recipeRef }] },
    select: { authorId: true },
  });
  if (!recipe || recipe.authorId !== viewer.userId) {
    return { ok: false, res: NextResponse.json({ error: "not_found" }, { status: 404 }) };
  }
  return { ok: true, userId: viewer.userId, role: viewer.role, isCreator: viewer.creatorEnabled, creatorOnly: true };
}

/** Author scope for APIs addressed by a variation id rather than a recipe ref. */
export async function requireVariationAuthor(variationId: string): Promise<
  { ok: true; userId: string; role: string; isCreator: boolean; creatorOnly: boolean } | { ok: false; res: NextResponse }
> {
  const viewer = await liveRole();
  if (!viewer) {
    return { ok: false, res: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  }
  if (isAdminRole(viewer.role)) {
    const session = await getServerSession(authOptions).catch(() => null);
    const mfaError = await adminMfaGate(viewer.userId, session?.user?.adminSessionId);
    if (mfaError) return { ok: false, res: mfaError };
    return { ok: true, userId: viewer.userId, role: viewer.role, isCreator: viewer.creatorEnabled, creatorOnly: false };
  }
  if (!isPanelRole(viewer.role) && !viewer.creatorEnabled) {
    return { ok: false, res: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  }
  const variation = await db.recipeVariation.findFirst({
    where: { id: variationId, recipe: { authorId: viewer.userId } },
    select: { id: true },
  });
  if (!variation) {
    return { ok: false, res: NextResponse.json({ error: "not_found" }, { status: 404 }) };
  }
  return { ok: true, userId: viewer.userId, role: viewer.role, isCreator: viewer.creatorEnabled, creatorOnly: true };
}

export async function requireAdmin(): Promise<
  { ok: true; userId: string } | { ok: false; res: NextResponse }
> {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) {
    return {
      ok: false,
      res: NextResponse.json({ error: "unauthorized" }, { status: 401 }),
    };
  }
  if (session?.user?.usernameRequired) {
    return { ok: false, res: NextResponse.json({ error: "username_required" }, { status: 428 }) };
  }
  const live = await getLiveUser(userId);
  if (!live || !isAdminRole(live.role) || !sessionVersionMatches(session?.user?.sver, live)) {
    return {
      ok: false,
      res: NextResponse.json({ error: "forbidden" }, { status: 403 }),
    };
  }
  const mfaError = await adminMfaGate(userId, session?.user?.adminSessionId);
  if (mfaError) return { ok: false, res: mfaError };
  return { ok: true, userId };
}
