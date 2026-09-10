import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { getApprovalCounts, listPendingApprovals } from "@/lib/repositories/partners";

/**
 * GET /api/admin/approvals (PHASE 3A)
 *   ?type=products|recipes — pending rows with partner attribution
 *   ?scope=counts          — sidebar badge counts {partners, products, recipes}
 */
export async function GET(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const url = new URL(request.url);
  if (url.searchParams.get("scope") === "counts") {
    return NextResponse.json({ counts: await getApprovalCounts() });
  }
  const type = url.searchParams.get("type") === "recipes" ? "recipes" : "products";
  const items = await listPendingApprovals(type);
  return NextResponse.json({ items });
}
