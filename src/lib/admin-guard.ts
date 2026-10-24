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
 * Admin API guards (R4a/R4b) — session identity + LIVE role from the DB.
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
  // R5a: session-version gate — a password change/reset elsewhere kills
  // this session on every sensitive surface
  if (!live || !isPanelRole(live.role) || !sessionVersionMatches(session?.user?.sver, live)) {
    return {
      ok: false,
      res: NextResponse.json({ error: "forbidden" }, { status: 403 }),
    };
  }
  return { ok: true, userId };
}

/**
 * Panel roles OR creator-enabled users. Used by recipe authoring APIs: the
 * recipe LIST is scoped to the caller in those routes; the recipe-specific
 * routes use requireRecipeAuthor for the ownership check.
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
  return {
    ok: true,
    userId: viewer.userId,
    role: viewer.role,
    isCreator: viewer.creatorEnabled,
    creatorOnly: viewer.creatorEnabled && !isPanelRole(viewer.role),
  };
}

/**
 * A recipe mutation is allowed for panel roles, OR for a creator-only user
 * who AUTHORED that recipe. Any other creator-only user gets 403 (the row is never
 * even revealed). Used by the recipe GET/PATCH/DELETE + variation routes.
 */
export async function requireRecipeAuthor(recipeRef: string): Promise<
  { ok: true; userId: string; role: string; isCreator: boolean; creatorOnly: boolean } | { ok: false; res: NextResponse }
> {
  const viewer = await liveRole();
  if (!viewer) {
    return { ok: false, res: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  }
  if (isPanelRole(viewer.role)) return { ok: true, userId: viewer.userId, role: viewer.role, isCreator: viewer.creatorEnabled, creatorOnly: false };
  if (!viewer.creatorEnabled) {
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
  return { ok: true, userId: viewer.userId, role: viewer.role, isCreator: true, creatorOnly: true };
}

/** Author scope for APIs addressed by a variation id rather than a recipe ref. */
export async function requireVariationAuthor(variationId: string): Promise<
  { ok: true; userId: string; role: string; isCreator: boolean; creatorOnly: boolean } | { ok: false; res: NextResponse }
> {
  const viewer = await liveRole();
  if (!viewer) {
    return { ok: false, res: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  }
  if (isPanelRole(viewer.role)) return { ok: true, userId: viewer.userId, role: viewer.role, isCreator: viewer.creatorEnabled, creatorOnly: false };
  if (!viewer.creatorEnabled) {
    return { ok: false, res: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  }
  const variation = await db.recipeVariation.findFirst({
    where: { id: variationId, recipe: { authorId: viewer.userId } },
    select: { id: true },
  });
  if (!variation) {
    return { ok: false, res: NextResponse.json({ error: "not_found" }, { status: 404 }) };
  }
  return { ok: true, userId: viewer.userId, role: viewer.role, isCreator: true, creatorOnly: true };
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
  return { ok: true, userId };
}
