import { NextResponse } from "next/server";
import { requireLiveMe } from "@/lib/me-guard";
import { getMembershipView } from "@/lib/repositories/members";

/**
 * GET /api/me/membership (R5b Phase 4) — the /me card + /club CTA feed.
 * Session-gated (requireLiveMe); 1 query. Returns { membership: null }
 * for signed-in non-members — the honest empty state, never a fake row.
 */
export async function GET() {
  const gate = await requireLiveMe();
  if (!gate.ok) return gate.res;
  return NextResponse.json({ membership: await getMembershipView(gate.userId) });
}
