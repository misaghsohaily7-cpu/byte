import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import {
  grantMembership,
  listPlansAdmin,
  listMembershipsAdmin,
  listMembershipAudit,
  membershipStats,
  recordMembershipAudit,
  clubFunnelStats,
  getClubLaunchReadiness,
} from "@/lib/repositories/members";

/**
 * /api/admin/members (R5b Phase 4) — BYTE CLUB membership administration.
 * ADMIN-ONLY (requireAdmin — real 403 for editors; the page renders the
 * matching honest notice).
 *
 * GET  → { rows, stats, plans } (list + effective counts + grantable plans)
 * POST { userId, planSlug, days: number|null } → grant (source = "manual")
 */
const grantSchema = z.object({
  userId: z.string().min(20).max(64),
  planSlug: z.string().min(1).max(32),
  days: z.number().int().min(1).max(3650).nullable(),
});

export async function GET() {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;
  const [rows, stats, plans, audit, funnel, readiness] = await Promise.all([
    listMembershipsAdmin(),
    membershipStats(),
    listPlansAdmin(),
    listMembershipAudit(40),
    clubFunnelStats(),
    getClubLaunchReadiness(),
  ]);
  return NextResponse.json({ rows, stats, plans, audit, funnel, readiness });
}

export async function POST(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = grantSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const plans = await listPlansAdmin();
  const target = plans.find((p) => p.slug === parsed.data.planSlug);
  if (!target) {
    return NextResponse.json({ error: "bad_plan" }, { status: 400 });
  }

  const result = await grantMembership({
    userId: parsed.data.userId,
    planId: target.id,
    days: parsed.data.days,
  });
  if (!result.ok) {
    const status = result.code === "already_active" ? 409 : 400;
    return NextResponse.json({ error: result.code }, { status });
  }
  await recordMembershipAudit({
    actorId: guard.userId,
    targetUserId: parsed.data.userId,
    action: "manual_membership_granted",
    entityType: "subscription",
    after: { planId: target.id, days: parsed.data.days },
  });
  return NextResponse.json({ ok: true }, { status: 201 });
}
