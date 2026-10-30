import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { reconcilePayment } from "@/lib/payments/reconcile";
import {
  getPaymentForVerification,
  listPaymentReconciliationQueue,
} from "@/lib/repositories/payments";
import { recordMembershipAudit } from "@/lib/repositories/members";

const retrySchema = z.object({ orderRef: z.string().min(6).max(64) });

/** Admin-only review and one-at-a-time retry for unresolved checkout states. */
export async function GET() {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;
  const payments = await listPaymentReconciliationQueue();
  return NextResponse.json({ payments }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = retrySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  const before = await getPaymentForVerification(parsed.data.orderRef);
  if (!before) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (before.status !== "pending") return NextResponse.json({ error: "payment_not_pending" }, { status: 409 });

  try {
    const result = await reconcilePayment(parsed.data.orderRef, undefined, { force: true });
    await recordMembershipAudit({
      actorId: guard.userId,
      action: "payment_reconciliation_retry",
      entityType: "payment",
      entityId: parsed.data.orderRef,
      before: { status: before.status, attempts: before.reconciliationAttempts },
      after: { status: result.payment?.status ?? "pending", error: result.error ?? null },
    });
    const status = result.error ? 409 : 200;
    return NextResponse.json({ payment: result.payment, error: result.error }, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    await recordMembershipAudit({
      actorId: guard.userId,
      action: "payment_reconciliation_retry_failed",
      entityType: "payment",
      entityId: parsed.data.orderRef,
      before: { status: before.status, attempts: before.reconciliationAttempts },
      after: { status: "pending", error: "provider_or_settlement_unavailable" },
    });
    return NextResponse.json({ error: "verification_pending" }, { status: 502 });
  }
}
