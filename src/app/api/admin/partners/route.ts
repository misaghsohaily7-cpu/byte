import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { listAdminPartners } from "@/lib/repositories/partners";

/**
 * GET /api/admin/partners?status=all|pending|approved|rejected|suspended
 * (PHASE 3A) — admin partner list with owner email + verticals + counts.
 */
export async function GET(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const status = new URL(request.url).searchParams.get("status") ?? "all";
  const partners = await listAdminPartners(status);
  return NextResponse.json({ partners });
}
