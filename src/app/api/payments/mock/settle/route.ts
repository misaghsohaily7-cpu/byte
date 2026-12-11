import { NextResponse } from "next/server";
import { z } from "zod";
import { canAcceptPayments, getProvider, MockProvider } from "@/lib/payments";
import {
  getPaymentByOrderRef,
  settlePaymentFromPending,
} from "@/lib/repositories/payments";

/**
 * /api/payments/mock/settle (R5b Phase 2) — THE FAKE GATEWAY'S PAY ACTION.
 * Public by design: a real gateway is an external server that knows
 * nothing about BYTE sessions — the unguessable orderRef is the
 * capability. Only active when PAYMENT_PROVIDER=mock (otherwise 404).
 *
 * POST { ref, outcome: "paid" | "cancelled" } (native form POST — the
 * checkout buttons need zero client JS):
 *   1. gateway records the outcome (MockProvider.settlePayment)
 *   2. merchant-side verifyPayment + row settle — SAME REQUEST, so the
 *      row is terminal before the browser moves (no restart window)
 *   3. 303 back through the merchant callback (pass-through) → receipt
 *
 * Error contract (JSON): { error: "code" }
 *   invalid_input | not_found | already_settled | mock_only | server_error
 */
const settleSchema = z.object({
  ref: z.string().min(6).max(64),
  outcome: z.enum(["paid", "cancelled"]),
});

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production" || !canAcceptPayments()) {
    return NextResponse.json({ error: "mock_only" }, { status: 404 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = settleSchema.safeParse({
    ref: form.get("ref") ?? "",
    outcome: form.get("outcome") ?? "",
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const { ref, outcome } = parsed.data;

  const provider = getProvider();
  if (!(provider instanceof MockProvider)) {
    return NextResponse.json({ error: "mock_only" }, { status: 404 });
  }

  const payment = await getPaymentByOrderRef(ref);
  if (!payment) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (payment.provider !== "mock") {
    return NextResponse.json({ error: "mock_only" }, { status: 404 });
  }
  if (payment.status !== "pending") {
    return NextResponse.json({ error: "already_settled" }, { status: 409 });
  }

  try {
    // 1 — the gateway records the outcome
    provider.settlePayment(ref, outcome);
    // 2 — merchant verification + row settle (atomic with step 1)
    const verified = await provider.verifyPayment(ref, payment.amount, payment.currency);
    await settlePaymentFromPending(ref, {
      paid: verified.paid,
      providerRef: verified.providerRef,
      rawOutcome:
        typeof verified.raw?.outcome === "string" ? verified.raw.outcome : undefined,
    });
  } catch (err) {
    console.error("[payments] mock settle failed:", err);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }

  // 3 — back through the merchant return (idempotent pass-through)
  const status = outcome === "paid" ? "OK" : "NOK";
  return NextResponse.redirect(
    new URL(`/api/payments/callback?ref=${encodeURIComponent(ref)}&Status=${status}`, new URL(request.url).origin),
    303,
  );
}
