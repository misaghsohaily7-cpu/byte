import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { db } from "@/lib/db";
import { revokeAdminSession } from "@/lib/repositories/admin-security";
import { bufferRequestBodyBounded } from "@/lib/request-security";

export async function GET() {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;
  const rows = await db.adminSession.findMany({
    where: { userId: guard.userId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, userAgent: true, createdAt: true, lastSeenAt: true, expiresAt: true, mfaVerifiedAt: true },
  });
  return NextResponse.json({ sessions: rows }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function DELETE(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;
  const bounded = await bufferRequestBodyBounded(request, 2048);
  if (!bounded.ok) return NextResponse.json({ error: bounded.error }, { status: bounded.status });
  let body: unknown;
  try { body = await bounded.request.json(); } catch { return NextResponse.json({ error: "invalid_input" }, { status: 400 }); }
  const parsed = z.object({ sessionId: z.string().min(1).max(128) }).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  const revoked = await revokeAdminSession(guard.userId, parsed.data.sessionId);
  return revoked ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not_found" }, { status: 404 });
}
