import { NextResponse } from "next/server";
import { getClubExperience } from "@/lib/club-experience";
import { db } from "@/lib/db";
import { requireLiveMe } from "@/lib/me-guard";
import { getMembershipView } from "@/lib/repositories/members";

/**
 * GET /api/me/membership (R5b Phase 4) — the /me card + /club + /cart feed.
 * Session-gated (requireLiveMe). Returns { membership: null } for signed-in
 * non-members — the honest empty state, never a fake row — plus verified
 * creator inviteCode (if any) and live Club shop perks.
 */
export async function GET() {
  const gate = await requireLiveMe();
  if (!gate.ok) return gate.res;
  const [membership, experience, creatorRow] = await Promise.all([
    getMembershipView(gate.userId),
    getClubExperience(),
    db.user.findUnique({
      where: { id: gate.userId },
      select: { creatorEnabled: true, isVerified: true, inviteCode: true },
    }),
  ]);
  const creatorInviteCode =
    creatorRow?.creatorEnabled && creatorRow.isVerified && creatorRow.inviteCode
      ? creatorRow.inviteCode
      : null;

  return NextResponse.json(
    {
      membership,
      creatorInviteCode,
      clubPerks: {
        shopDiscountPct: experience.perks.shopDiscountPct,
        clubFreeShippingToman: experience.perks.clubFreeShippingToman,
      },
    },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } },
  );
}
