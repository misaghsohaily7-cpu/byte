import { NextResponse } from "next/server";
import { requirePanel } from "@/lib/admin-guard";
import { db } from "@/lib/db";
import { getApprovalCounts, listPendingApprovals } from "@/lib/repositories/partners";
import { getUserRole, isAdminRole } from "@/lib/repositories/users";

/**
 * GET /api/admin/approvals (PHASE 3A)
 *   ?type=products|recipes — pending rows with partner attribution
 *   ?scope=counts          — pending content counts, plus verifications & partner applications for admins
 */
export async function GET(request: Request) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;

  const url = new URL(request.url);
  if (url.searchParams.get("scope") === "counts") {
    const role = await getUserRole(guard.userId);
    const isAdmin = isAdminRole(role);
    const [counts, verifications] = await Promise.all([
      getApprovalCounts({ includePartners: isAdmin }),
      isAdmin
        ? db.user.count({ where: { instagramHandle: { not: null }, verificationProof: { not: null }, isVerified: false } })
        : Promise.resolve(0),
    ]);
    return NextResponse.json({ counts: { ...counts, verifications } });
  }
  const type = url.searchParams.get("type") === "recipes" ? "recipes" : "products";
  const items = await listPendingApprovals(type);
  return NextResponse.json({ items });
}
