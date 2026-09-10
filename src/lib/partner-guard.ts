import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getLiveUser, sessionVersionMatches } from "@/lib/repositories/users";
import { db } from "@/lib/db";
import type { Partner } from "@prisma/client";

/**
 * PHASE 3A — partner API guards. Mirrors admin-guard.ts: session identity
 * + LIVE user row (JWT role snapshot never trusted) + session-version gate.
 * `requirePartner` additionally resolves the caller's Partner row and
 * demands status="approved" — pending/rejected/suspended partners can
 * browse their status page but never touch write APIs.
 */

export async function requireSessionUser(): Promise<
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
  if (!live || !sessionVersionMatches(session?.user?.sver, live)) {
    return {
      ok: false,
      res: NextResponse.json({ error: "forbidden" }, { status: 403 }),
    };
  }
  return { ok: true, userId };
}

export async function requirePartner(): Promise<
  { ok: true; userId: string; partner: Partner } | { ok: false; res: NextResponse }
> {
  const sessionUser = await requireSessionUser();
  if (!sessionUser.ok) return sessionUser;

  const partner = await db.partner.findUnique({
    where: { userId: sessionUser.userId },
  });
  if (!partner) {
    return {
      ok: false,
      res: NextResponse.json({ error: "no_partner" }, { status: 403 }),
    };
  }
  if (partner.status !== "approved") {
    return {
      ok: false,
      res: NextResponse.json({ error: "partner_not_approved" }, { status: 403 }),
    };
  }
  return { ok: true, userId: sessionUser.userId, partner };
}
