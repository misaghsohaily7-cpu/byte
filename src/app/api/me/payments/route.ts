import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { requireLiveMe } from "@/lib/me-guard";
import { listMyPayments } from "@/lib/repositories/payments";
import { logError } from "@/lib/logger";

export const dynamic = "force-dynamic";

/** Private, owner-scoped payment history for /me. */
export async function GET() {
  const gate = await requireLiveMe();
  if (!gate.ok) return gate.res;

  try {
    const response = NextResponse.json({ payments: await listMyPayments(gate.userId) });
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    return response;
  } catch (error) {
    logError("[api/me/payments GET]", error, {
      requestId: (await headers()).get("x-request-id"),
    });
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
