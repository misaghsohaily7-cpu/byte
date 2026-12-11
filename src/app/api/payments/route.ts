import { NextResponse } from "next/server";
import { z } from "zod";
import { requireLiveMe } from "@/lib/me-guard";
import { rateLimitAsync } from "@/lib/rate-limit";
import { canAcceptPayments, getProvider } from "@/lib/payments";
import { applySafeDiscountsToman } from "@/lib/coupons";
import { tryIncrementCouponRedemption, validateCouponForCheckout } from "@/lib/repositories/coupons";
import {
  createPendingPayment,
  getPaymentByOrderRef,
  setPaymentGatewayRef,
} from "@/lib/repositories/payments";
import { getSellablePlan, recordClubEvent } from "@/lib/repositories/members";

/**
 * /api/payments (R5b Phase 2) — merchant side of the payment socket.
 *
 * POST { planId }  → login-gated, rate-limited. The amount and term are loaded server-side.
 *   Creates the Payment row ("pending", provider recorded per row),
 *   asks the active provider for a checkout redirect, returns
 *   { orderRef, redirectUrl, status }.
 *
 * GET ?ref=<orderRef> → the owner of the row gets the full ledger view —
 *   the VERIFY evidence surface (pending → paid).
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | session_expired | invalid_input | rate_limited |
 *   not_found | forbidden | provider_error | payment_status_unknown | server_error
 */

const createSchema = z.object({
  planId: z.string().min(1).max(64),
  couponCode: z.string().trim().max(40).optional(),
});

const querySchema = z.object({ ref: z.string().min(6).max(64) });

export async function POST(request: Request) {
  const me = await requireLiveMe();
  if (!me.ok) return me.res;
  if (!canAcceptPayments()) return NextResponse.json({ error: "payment_unavailable" }, { status: 503 });

  // 10 payment attempts per hour per user — generous for testing,
  // tight enough to stop ledger spam
  if (!(await rateLimitAsync(`pay-create:${me.userId}`, 5, 3_600_000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  let body: unknown;
  let pendingOrderRef: string | null = null;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const plan = await getSellablePlan(parsed.data.planId);
  if (!plan || !["club", "pro"].includes(plan.accessLevel)) {
    return NextResponse.json({ error: "plan_unavailable" }, { status: 404 });
  }
  const periodDays = plan.interval === "monthly" ? 30 : plan.interval === "yearly" ? 365 : null;
  if (!periodDays || plan.priceAmount <= 0 || (plan.currency !== "IRT" && plan.currency !== "IRR")) {
    return NextResponse.json({ error: "plan_unavailable" }, { status: 409 });
  }

  let payableAmount = plan.priceAmount;
  let appliedCoupon: { code: string; discountToman: bigint } | null = null;
  const rawCouponCode = parsed.data.couponCode?.trim() || "";
  if (rawCouponCode) {
    const planToman =
      plan.currency === "IRR" ? BigInt(Math.floor(plan.priceAmount / 10)) : BigInt(plan.priceAmount);
    const couponCheck = await validateCouponForCheckout({
      code: rawCouponCode,
      scope: "club",
      subtotalToman: planToman,
    });
    if (!couponCheck.valid || !couponCheck.coupon) {
      return NextResponse.json(
        { error: "invalid_coupon", reason: couponCheck.reason ?? "not_found" },
        { status: 400 },
      );
    }
    const { appliedCouponDiscountToman, discountedSubtotalToman } = applySafeDiscountsToman(
      planToman,
      BigInt(0),
      couponCheck.discountToman,
    );
    const incremented = await tryIncrementCouponRedemption(
      couponCheck.coupon.code,
      couponCheck.coupon.maxRedemptions,
    );
    if (!incremented) {
      return NextResponse.json(
        { error: "invalid_coupon", reason: "redemption_limit_reached" },
        { status: 409 },
      );
    }
    payableAmount =
      plan.currency === "IRR"
        ? Number(discountedSubtotalToman * BigInt(10))
        : Number(discountedSubtotalToman);
    appliedCoupon = {
      code: couponCheck.coupon.code,
      discountToman: appliedCouponDiscountToman,
    };
  }

  try {
    const provider = getProvider();
    const payment = await createPendingPayment({
      userId: me.userId,
      amount: payableAmount,
      currency: plan.currency,
      provider: provider.name,
      plan: {
        planId: plan.id,
        planNameFa: plan.nameFa,
        planNameEn: plan.nameEn,
        planInterval: plan.interval,
        planAccessLevel: plan.accessLevel,
        periodDays,
        entitlementSnapshot: plan.entitlementSnapshot,
      },
    });
    pendingOrderRef = payment.orderRef;
    const callbackUrl = new URL(
      `/api/payments/callback?ref=${encodeURIComponent(payment.orderRef)}`,
      new URL(process.env.NEXTAUTH_URL!).origin,
    ).toString();
    const checkout = await provider.createPayment(
      payment.amount,
      payment.currency,
      callbackUrl,
    );
    await setPaymentGatewayRef(payment.orderRef, checkout.paymentRef);
    // Analytics must not turn a valid checkout into a failed API response.
    try {
      await recordClubEvent({ userId: me.userId, event: "checkout_start", tier: plan.accessLevel, planId: plan.id });
    } catch (eventError) {
      console.error("[payments] checkout event write failed:", eventError);
    }
    return NextResponse.json({
      orderRef: payment.orderRef,
      redirectUrl: checkout.redirectUrl,
      status: payment.status,
      ...(appliedCoupon
        ? {
            couponCode: appliedCoupon.code,
            discountToman: appliedCoupon.discountToman.toString(),
          }
        : {}),
    });
  } catch (err) {
    console.error("[payments] create failed:", err);
    // A timeout or lost response may hide a successful gateway request. Keep
    // the row pending and surface its reference so the user does not blindly
    // retry and create a second checkout. Ops reconciliation is still needed.
    if (pendingOrderRef) {
      return NextResponse.json({ error: "payment_status_unknown", orderRef: pendingOrderRef }, { status: 502 });
    }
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
  return NextResponse.json({ payment }, { headers: { "Cache-Control": "private, no-store" } });
}
