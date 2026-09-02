import { NextResponse } from "next/server";
import { z } from "zod";
import { requireLiveMe } from "@/lib/me-guard";
import { rateLimit } from "@/lib/rate-limit";
import { getProvider } from "@/lib/payments";
import {
  createPendingPayment,
  getPaymentByOrderRef,
} from "@/lib/repositories/payments";

/**
 * /api/payments (R5b Phase 2) — merchant side of the payment socket.
 *
 * POST { amount, currency? }  → login-gated, rate-limited (10/hour/user).
 *   Creates the Payment row ("pending", provider recorded per row),
 *   asks the active provider for a checkout redirect, returns
 *   { orderRef, redirectUrl, status }.
 *
 * GET ?ref=<orderRef> → the owner of the row gets the full ledger view —
 *   the VERIFY evidence surface (pending → paid).
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | session_expired | invalid_input | rate_limited |
 *   not_found | forbidden | provider_error | server_error
 */

const createSchema = z.object({
  // integer IRR amounts; floor keeps placeholder dust out of the ledger
  amount: z.number().int().min(1000).max(1_000_000_000),
  currency: z.enum(["IRR"]).default("IRR"),
});

const querySchema = z.object({ ref: z.string().min(6).max(64) });

export async function POST(request: Request) {
  const me = await requireLiveMe();
  if (!me.ok) return me.res;

  // 10 payment attempts per hour per user — generous for testing,
  // tight enough to stop ledger spam
  if (!rateLimit(`pay-create:${me.userId}`, 10, 3_600_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const provider = getProvider();
    const payment = await createPendingPayment({
      userId: me.userId,
      amount: parsed.data.amount,
      currency: parsed.data.currency,
      provider: provider.name,
    });
    const callbackUrl = `/api/payments/callback?ref=${encodeURIComponent(payment.orderRef)}`;
    const { redirectUrl } = await provider.createPayment(
      payment.amount,
      payment.currency,
      callbackUrl,
    );
    return NextResponse.json({
      orderRef: payment.orderRef,
      redirectUrl,
      status: payment.status,
    });
  } catch (err) {
    console.error("[payments] create failed:", err);
    return NextResponse.json({ error: "provider_error" }, { status: 502 });
  }
}

export async function GET(request: Request) {
  const me = await requireLiveMe();
  if (!me.ok) return me.res;

  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    ref: url.searchParams.get("ref") ?? "",
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const payment = await getPaymentByOrderRef(parsed.data.ref);
  if (!payment) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (payment.userId !== me.userId) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  return NextResponse.json({ payment });
}
