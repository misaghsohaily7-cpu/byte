import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getLiveUser, sessionVersionMatches } from "@/lib/repositories/users";
import { getPartnerByUserId } from "@/lib/repositories/partners";
import { db } from "@/lib/db";
import type { Partner } from "@prisma/client";
import { redirect } from "next/navigation";

/**
 * PHASE 3A — partner API guards. Mirrors admin-guard.ts: session identity
 * + LIVE user row (JWT role snapshot never trusted) + session-version gate.
 * `requirePartner` additionally resolves the caller's Partner row and
 * demands status="approved" — pending/rejected/suspended partners can
 * browse their status page but never touch write APIs.
 */

type PartnerSessionResolution =
  | { kind: "anonymous" }
  | { kind: "username_required" }
  | { kind: "invalid" }
  | { kind: "ok"; userId: string; name: string | null; role: string };

async function resolvePartnerSession(): Promise<PartnerSessionResolution> {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) return { kind: "anonymous" };
  if (session.user.usernameRequired) return { kind: "username_required" };

  const live = await getLiveUser(userId);
  if (!live || !sessionVersionMatches(session?.user?.sver, live)) {
    return { kind: "invalid" };
  }

  return {
    kind: "ok",
    userId,
    name: session?.user?.name ?? null,
    role: live.role,
  };
}

/** A verified live identity for server-rendered partner pages. */
export async function getPartnerPageUser(): Promise<
  { userId: string; name: string | null; role: string } | null
> {
  const result = await resolvePartnerSession();
  return result.kind === "ok"
    ? { userId: result.userId, name: result.name, role: result.role }
    : null;
}

/** Redirect anonymous, deactivated, or stale-session visitors before page data is read. */
export async function requirePartnerPageUser(nextPath: string): Promise<{
  userId: string;
  name: string | null;
  role: string;
}> {
  const result = await resolvePartnerSession();
  if (result.kind === "username_required") {
    redirect(`/account/complete-username?next=${encodeURIComponent(nextPath)}`);
  }
  if (result.kind !== "ok") {
    redirect(`/login?callbackUrl=${encodeURIComponent(nextPath)}`);
  }
  return { userId: result.userId, name: result.name, role: result.role };
}

/** Approved-partner page gate, with live-session validation before partner lookup. */
export async function requireApprovedPartnerPage(nextPath: string): Promise<{
  userId: string;
  name: string | null;
  role: string;
  partner: NonNullable<Awaited<ReturnType<typeof getPartnerByUserId>>>;
}> {
  const viewer = await requirePartnerPageUser(nextPath);
  const partner = await getPartnerByUserId(viewer.userId);
  if (!partner || partner.status !== "approved") redirect("/partner");
  return { ...viewer, partner };
}

export async function requireSessionUser(): Promise<
  { ok: true; userId: string } | { ok: false; res: NextResponse }
> {
  const result = await resolvePartnerSession();
  if (result.kind === "anonymous") {
    return {
      ok: false,
      res: NextResponse.json({ error: "unauthorized" }, { status: 401 }),
    };
  }
  if (result.kind === "invalid") {
    return {
      ok: false,
      res: NextResponse.json({ error: "forbidden" }, { status: 403 }),
    };
  }
  if (result.kind === "username_required") {
    return { ok: false, res: NextResponse.json({ error: "username_required" }, { status: 428 }) };
  }
  return { ok: true, userId: result.userId };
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
