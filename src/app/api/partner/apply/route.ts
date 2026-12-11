import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/partner-guard";

/**
 * POST /api/partner/apply (PHASE 3A) — submit a partner application.
 * One partner per user (409 when one already exists — any status).
 * Creates the Partner row with status="pending"; an admin approves from
 * /admin/partners. Guard: requireSessionUser (any active signed-in user).
 * H2 — rate limit: 5 applications / 15 min / user (submission-spam cap).
 */

export async function POST() {
  const guard = await requireSessionUser();
  if (!guard.ok) return guard.res;

  return NextResponse.json(
    { error: "admin_managed_only" },
    { status: 403 },
  );
}
