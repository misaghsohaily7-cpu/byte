import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { reconcilePayment } from "@/lib/payments/reconcile";
import { listDuePaymentReconciliations } from "@/lib/repositories/payments";

function tokenMatches(provided: string, expected: string): boolean {
  const suppliedHash = createHash("sha256").update(provided).digest();
  const expectedHash = createHash("sha256").update(expected).digest();
  return timingSafeEqual(suppliedHash, expectedHash);
}

/** Scheduler entry point. Provision an external scheduler and BYTE_RECONCILE_SECRET before enabling. */
export async function POST(request: Request) {
  const expected = process.env.BYTE_RECONCILE_SECRET?.trim();
  if (!expected) return NextResponse.json({ error: "scheduler_not_configured" }, { status: 503 });
  const authorization = request.headers.get("authorization") ?? "";
  const provided = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!provided || !tokenMatches(provided, expected)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const orderRefs = await listDuePaymentReconciliations(new Date(), 20);
  let verified = 0;
  let pending = 0;
  let failed = 0;
  for (const orderRef of orderRefs) {
    try {
      const result = await reconcilePayment(orderRef);
      if (result.payment?.status === "paid" || result.payment?.status === "failed" || result.payment?.status === "cancelled") verified += 1;
      else pending += 1;
    } catch {
      failed += 1;
    }
  }
  return NextResponse.json({ selected: orderRefs.length, verified, pending, failed }, {
    headers: { "Cache-Control": "no-store" },
  });
}
