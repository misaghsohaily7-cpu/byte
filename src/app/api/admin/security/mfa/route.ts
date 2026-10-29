import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLiveUser, isAdminRole, sessionVersionMatches } from "@/lib/repositories/users";
import { beginAdminMfaSetup, confirmAdminMfaSetup, disableAdminMfa, getAdminSecurityStatus, recoverAdminMfa, verifyAdminMfaSession } from "@/lib/repositories/admin-security";
import { bufferRequestBodyBounded } from "@/lib/request-security";

const inputSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("begin"), password: z.string().min(1).max(256) }),
  z.object({ action: z.literal("confirm"), password: z.string().min(1).max(256), code: z.string().min(1).max(32) }),
  z.object({ action: z.literal("verify"), code: z.string().min(1).max(32) }),
  z.object({ action: z.literal("disable"), password: z.string().min(1).max(256), code: z.string().min(1).max(32) }),
  z.object({ action: z.literal("recover"), password: z.string().min(1).max(256), recoveryToken: z.string().min(1).max(512) }),
]);

async function currentAdmin() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) } as const;
  const live = await getLiveUser(userId);
  if (!live || !isAdminRole(live.role) || !sessionVersionMatches(session.user.sver, live)) {
    return { error: NextResponse.json({ error: "forbidden" }, { status: 403 }) } as const;
  }
  const sessionId = session.user.adminSessionId;
  if (!sessionId) return { error: NextResponse.json({ error: "admin_session_refresh_required" }, { status: 428 }) } as const;
  const ownSession = await db.adminSession.findFirst({ where: { id: sessionId, userId, revokedAt: null, expiresAt: { gt: new Date() } }, select: { id: true } });
  if (!ownSession) return { error: NextResponse.json({ error: "admin_session_invalid" }, { status: 401 }) } as const;
  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user) return { error: NextResponse.json({ error: "forbidden" }, { status: 403 }) } as const;
  return { userId, email: user.email, sessionId } as const;
}

function statusForReason(reason: string) {
  if (reason === "invalid") return 400;
  if (reason === "locked") return 429;
  if (reason === "not_found") return 404;
  if (reason === "unavailable") return 503;
  return 409;
}

export async function GET() {
  const viewer = await currentAdmin();
  if ("error" in viewer) return viewer.error;
  const status = await getAdminSecurityStatus(viewer.userId);
  if (!status) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return NextResponse.json({ ...status, currentSessionId: viewer.sessionId }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const viewer = await currentAdmin();
  if ("error" in viewer) return viewer.error;
  const bounded = await bufferRequestBodyBounded(request, 8 * 1024);
  if (!bounded.ok) return NextResponse.json({ error: bounded.error }, { status: bounded.status });
  let raw: unknown;
  try { raw = await bounded.request.json(); } catch { return NextResponse.json({ error: "invalid_input" }, { status: 400 }); }
  const parsed = inputSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });

  let result;
  switch (parsed.data.action) {
    case "begin":
      result = await beginAdminMfaSetup(viewer.userId, parsed.data.password, viewer.email);
      if (result.ok) return NextResponse.json({ ok: true, secret: result.secret, otpauthUrl: result.otpauthUrl }, { headers: { "Cache-Control": "private, no-store" } });
      break;
    case "confirm":
      result = await confirmAdminMfaSetup({ userId: viewer.userId, sessionId: viewer.sessionId, password: parsed.data.password, code: parsed.data.code });
      if (result.ok) return NextResponse.json({ ok: true, recoveryCodes: result.recoveryCodes }, { headers: { "Cache-Control": "private, no-store" } });
      break;
    case "verify":
      result = await verifyAdminMfaSession({ userId: viewer.userId, sessionId: viewer.sessionId, code: parsed.data.code });
      if (result.ok) return NextResponse.json({ ok: true });
      break;
    case "disable":
      result = await disableAdminMfa({ userId: viewer.userId, sessionId: viewer.sessionId, password: parsed.data.password, code: parsed.data.code });
      if (result.ok) return NextResponse.json({ ok: true, signedOut: true });
      break;
    case "recover":
      result = await recoverAdminMfa({ userId: viewer.userId, password: parsed.data.password, recoveryToken: parsed.data.recoveryToken });
      if (result.ok) return NextResponse.json({ ok: true, signedOut: true });
      break;
  }
  return NextResponse.json({ error: result?.reason ?? "invalid_input" }, { status: statusForReason(result?.reason ?? "invalid") });
}
