import { NextResponse } from "next/server";
import { z } from "zod";
import { requireLiveMe } from "@/lib/me-guard";
import { rateLimitAsync } from "@/lib/rate-limit";
import { reconcilePayment } from "@/lib/payments/reconcile";
import { getPaymentForVerification } from "@/lib/repositories/payments";

const schema = z.object({ ref: z.string().min(6).max(64) });

/** Owner-triggered retry for a pending/indeterminate provider verification. */
export async function POST(request: Request) {
  const me = await requireLiveMe();
  if (!me.ok) return me.res;
  if (!(await rateLimitAsync(`pay-reconcile:${me.userId}`, 5, 60_000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  const row = await getPaymentForVerification(parsed.data.ref);
  if (!row) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (row.userId !== me.userId) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  try {
    const result = await reconcilePayment(parsed.data.ref, undefined, { force: true });
    if (result.error) return NextResponse.json({ error: result.error }, { status: 409 });
    return NextResponse.json({ payment: result.payment }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[payments] reconciliation retry failed:", error);
    return NextResponse.json({ error: "verification_pending" }, { status: 502 });
  }
}
