import { NextResponse } from "next/server";
import { requireLiveMe } from "@/lib/me-guard";
import { resolveViewer } from "@/lib/membership";
import { canUseClubFeature, getClubPolicy, getFeaturePolicy } from "@/lib/club-policy";

export async function requireProductionProjectAccess(write = false, allowDelete = false) {
  const account = await requireLiveMe();
  if (!account.ok) return { ok: false as const, res: account.res };

  const [viewer, policy] = await Promise.all([resolveViewer(), getClubPolicy()]);
  if (viewer.userId !== account.userId) {
    return {
      ok: false as const,
      res: NextResponse.json({ error: "session_expired" }, { status: 401 }),
    };
  }

  const feature = getFeaturePolicy(policy, "production-workbench");
  const canEdit = canUseClubFeature(feature, viewer.accessLevel, viewer.entitlementSnapshot, { type: "feature", key: "production-workbench" });
  if (write && !canEdit && !allowDelete) {
    return {
      ok: false as const,
      res: NextResponse.json({ error: "pro_membership_required" }, { status: 403 }),
    };
  }

  return { ok: true as const, userId: account.userId, canEdit };
}
