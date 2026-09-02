import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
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
  const live = await getLiveUser(userId);
  if (!live || !isAdminRole(live.role) || !sessionVersionMatches(session?.user?.sver, live)) {
    return {
      ok: false,
      res: NextResponse.json({ error: "forbidden" }, { status: 403 }),
    };
  }
  return { ok: true, userId };
}
