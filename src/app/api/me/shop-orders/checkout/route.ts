import { NextResponse } from "next/server";
import { z } from "zod";
import { readBoundedJson } from "@/lib/bounded-json";
import { logError } from "@/lib/logger";
import { requireLiveMe } from "@/lib/me-guard";
import { canAcceptPayments, getProvider } from "@/lib/payments";
import { rateLimitAsync } from "@/lib/rate-limit";
import {
  createPendingShopPayment,
  setPaymentGatewayRef,
  setPaymentReconciliationError,
} from "@/lib/repositories/payments";
import {
  createPayableShopOrder,
  ShopOrderDraftError,
} from "@/lib/repositories/shop-orders";
import { shopShippingSchema } from "@/lib/shop-shipping";

export const dynamic = "force-dynamic";

const itemSchema = z
  .object({
    productId: z.string().min(1).max(64).optional(),
    productSlug: z.string().min(1).max(120).optional(),
    variantId: z.string().min(1).max(64).optional(),
    quantity: z.number().int().min(1).max(99),
  })
  .strict()
  .refine((item) => Boolean(item.productId || item.productSlug), {
    message: "product_ref_required",
  });

const requestSchema = z
  .object({
    items: z
      .array(itemSchema)
      .min(1)
      .max(50)
      .superRefine((items, context) => {
        const seen = new Set<string>();
        items.forEach((item, index) => {
          const ref = item.productId ? `id:${item.productId}` : `slug:${item.productSlug}`;
          const key = `${ref}\u0000${item.variantId ?? ""}`;
          if (seen.has(key)) context.addIssue({ code: "custom", path: [index], message: "duplicate_item" });
          seen.add(key);
        });
      }),
    shipping: shopShippingSchema,
    couponCode: z.string().trim().max(40).optional(),
  })
  .strict();

function privateJson(body: unknown, status = 200) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

/**
 * POST /api/me/shop-orders/checkout — create a payable ShopOrder (with shipping
 * quote & 15m inventory hold) and open a gateway checkout attempt.
 */
export async function POST(request: Request) {
  const gate = await requireLiveMe();
  if (!gate.ok) return gate.res;
  if (!canAcceptPayments()) {
    return privateJson({ error: "payment_unavailable" }, 503);
  }
  if (!(await rateLimitAsync(`shop-checkout:${gate.userId}`, 5, 3_600_000))) {
    return privateJson({ error: "rate_limited" }, 429);
  }

  const body = await readBoundedJson(request, 24_000);
  if (!body.ok) {
    return privateJson(
      { error: body.reason === "too_large" ? "payload_too_large" : "invalid_json" },
      body.reason === "too_large" ? 413 : 400,
    );
  }
  const parsed = requestSchema.safeParse(body.value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return privateJson(
      {
        error: "invalid_input",
        field: issue?.path?.join(".") || null,
        code: issue?.message || null,
      },
      400,
    );
  }

  let pendingOrderRef: string | null = null;
  try {
    const order = await createPayableShopOrder(
      gate.userId,
      parsed.data.items,
      parsed.data.shipping,
      { couponCode: parsed.data.couponCode },
    );
    const totalToman = order.totalAmountToman;
    if (totalToman == null || totalToman <= BigInt(0)) {
      return privateJson({ error: "invalid_order" }, 400);
    }

    const provider = getProvider();
    const payment = await createPendingShopPayment({
      userId: gate.userId,
      shopOrderId: order.id,
      amount: Number(totalToman),
      currency: "IRT",
      provider: provider.name,
    });
    pendingOrderRef = payment.orderRef;

    const baseOrigin = process.env.NEXTAUTH_URL
      ? new URL(process.env.NEXTAUTH_URL).origin
      : new URL(request.url).origin;
    const callbackUrl = new URL(
      `/api/payments/callback?ref=${encodeURIComponent(payment.orderRef)}`,
      baseOrigin,
    ).toString();

    const checkout = await provider.createPayment(
      payment.amount,
      payment.currency,
      callbackUrl,
      { description: "خرید از فروشگاه بایت" },
    );
    await setPaymentGatewayRef(payment.orderRef, checkout.paymentRef);

    return privateJson({
      orderRef: payment.orderRef,
      shopOrderRef: order.orderRef,
      redirectUrl: checkout.redirectUrl,
      status: payment.status,
      pricing: {
        originalSubtotalToman: order.pricingBreakdown.originalSubtotalToman,
        clubDiscountPct: order.pricingBreakdown.clubDiscountPct,
        clubDiscountToman: order.pricingBreakdown.clubDiscountToman,
        couponCode: order.pricingBreakdown.couponCode,
        couponDiscountToman: order.pricingBreakdown.couponDiscountToman,
        shippingAmountToman: (order.shippingAmountToman ?? BigInt(0)).toString(),
        totalAmountToman: totalToman.toString(),
      },
    });
  } catch (error) {
    if (error instanceof ShopOrderDraftError) {
      const status =
        error.code === "invalid_order" || error.code === "invalid_coupon" ? 400 : 409;
      return privateJson(
        { error: error.code, ...(error.reason ? { reason: error.reason } : {}) },
        status,
      );
    }
    logError("[api/me/shop-orders/checkout POST]", error, {
      requestId: request.headers.get("x-request-id"),
    });
    if (pendingOrderRef) {
      await setPaymentReconciliationError(pendingOrderRef, "gateway_start_unknown").catch(() => false);
      return privateJson(
        { error: "payment_status_unknown", orderRef: pendingOrderRef },
        502,
      );
    }
    return privateJson({ error: "provider_error" }, 502);
  }
}
