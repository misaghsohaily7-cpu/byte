import { NextResponse } from "next/server";
import { requireLiveMe } from "@/lib/me-guard";
import { resolveViewer } from "@/lib/membership";

export async function requireProductionProjectAccess(write = false) {
  const account = await requireLiveMe();
  if (!account.ok) return { ok: false as const, res: account.res };

  const viewer = await resolveViewer();
  if (viewer.userId !== account.userId) {
    return {
      ok: false as const,
      res: NextResponse.json({ error: "session_expired" }, { status: 401 }),
    };
  }

  if (write && viewer.accessLevel !== "pro") {
    return {
      ok: false as const,
      res: NextResponse.json({ error: "pro_membership_required" }, { status: 403 }),
    };
  }

  return { ok: true as const, userId: account.userId, canEdit: viewer.accessLevel === "pro" };
}
