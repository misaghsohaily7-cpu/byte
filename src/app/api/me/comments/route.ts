import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { requireLiveMe } from "@/lib/me-guard";
import { listMyComments } from "@/lib/repositories/comments";
import { logError } from "@/lib/logger";

/**
 * P2 — GET /api/me/comments — MY_COMMENTS for the /me dashboard: the
 * caller's own comments (any status), newest first, with excerpt, status
 * badge data and the public href of the commented piece.
 * Error contract (JSON): { error: "code" } — unauthorized | server_error
 */
export async function GET() {
  const gate = await requireLiveMe();
  if (!gate.ok) return gate.res;

  try {
    return NextResponse.json({ comments: await listMyComments(gate.userId) });
  } catch (error) {
    logError("[api/me/comments GET]", error, {
      requestId: (await headers()).get("x-request-id"),
    });
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
