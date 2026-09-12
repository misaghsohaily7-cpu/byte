import { NextResponse } from "next/server";
import { requirePanel } from "@/lib/admin-guard";
import { getApprovalCounts, listPendingApprovals } from "@/lib/repositories/partners";

/**
 * GET /api/admin/approvals (PHASE 3A)
 *   ?type=products|recipes — pending rows with partner attribution
 *   ?scope=counts          — sidebar badge counts {partners, products, recipes}
 * P2 role panels → requirePanel (the editor's Approvals desk reads this;
 * partner APPLICATION management stays admin-only on /admin/partners).
 */
export async function GET(request: Request) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;

  const url = new URL(request.url);
  if (url.searchParams.get("scope") === "counts") {
    return NextResponse.json({ counts: await getApprovalCounts() });
  }
  const type = url.searchParams.get("type") === "recipes" ? "recipes" : "products";
  const items = await listPendingApprovals(type);
  return NextResponse.json({ items });
}
