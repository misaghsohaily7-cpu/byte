import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  requireLiveMe: vi.fn(),
  canAcceptPayments: vi.fn(),
  getProvider: vi.fn(),
  rateLimit: vi.fn(),
  createPayableShopOrder: vi.fn(),
  createPendingShopPayment: vi.fn(),
  setPaymentGatewayRef: vi.fn(),
  setPaymentReconciliationError: vi.fn(),
  createPayment: vi.fn(),
}));

vi.mock("@/lib/me-guard", () => ({ requireLiveMe: h.requireLiveMe }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: h.rateLimit,
  rateLimitAsync: (...args: unknown[]) => Promise.resolve((h.rateLimit as (...a: unknown[]) => boolean)(...args)),
}));
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }));
vi.mock("@/lib/payments", () => ({
  canAcceptPayments: h.canAcceptPayments,
  getProvider: h.getProvider,
}));
vi.mock("@/lib/repositories/payments", () => ({
  createPendingShopPayment: h.createPendingShopPayment,
  setPaymentGatewayRef: h.setPaymentGatewayRef,
  setPaymentReconciliationError: h.setPaymentReconciliationError,
}));
vi.mock("@/lib/repositories/shop-orders", () => ({
  createPayableShopOrder: h.createPayableShopOrder,
  ShopOrderDraftError: class ShopOrderDraftError extends Error {
    code: string;
    reason?: string;
    constructor(code: string, reason?: string) {
      super(code);
      this.code = code;
      this.reason = reason;
    }
  },
}));

import { ShopOrderDraftError } from "@/lib/repositories/shop-orders";
import { POST } from "./route";

const validPayload = {
  items: [{ productSlug: "scale", quantity: 2 }],
  shipping: {
    shippingMethod: "pishtaz",
    countryCode: "IR",
    recipientName: "علی رضایی",
    recipientPhone: "09123456789",
    province: "تهران",
    city: "تهران",
    addressLine: "خیابان ولیعصر، کوچه بهار، پلاک ۱۲",
    postalCode: "1234567890",
  },
};

const makeRequest = (body: unknown) =>
  new Request("https://byte.test/api/me/shop-orders/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

describe("POST /api/me/shop-orders/checkout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXTAUTH_URL = "https://byte.test";
    h.requireLiveMe.mockResolvedValue({ ok: true, userId: "user-1", sver: 1 });
    h.canAcceptPayments.mockReturnValue(true);
    h.rateLimit.mockReturnValue(true);
    h.createPayableShopOrder.mockResolvedValue({
      id: "order-1",
      orderRef: "BYTE-P-1",
      shippingAmountToman: BigInt(75_000),
      totalAmountToman: BigInt(925_000),
      pricingBreakdown: {
        originalSubtotalToman: "850000",
        isClubMember: false,
        clubDiscountPct: 0,
        clubDiscountToman: "0",
        clubFreeShippingToman: null,
        couponCode: null,
        couponDiscountToman: "0",
        totalDiscountToman: "0",
        discountedSubtotalToman: "850000",
      },
    });
    h.createPendingShopPayment.mockResolvedValue({
      orderRef: "BYTE-PAY-1",
      amount: 925_000,
      currency: "IRT",
      status: "pending",
    });
    h.setPaymentReconciliationError.mockResolvedValue(true);
    h.createPayment.mockResolvedValue({
      paymentRef: "auth-123",
      redirectUrl: "https://gateway.test/pay/auth-123",
    });
    h.getProvider.mockReturnValue({ name: "mock", createPayment: h.createPayment });
  });

  it("blocks guests, unavailable gateway, and rate-limited requests", async () => {
    h.requireLiveMe.mockResolvedValueOnce({ ok: false, res: new Response(null, { status: 401 }) });
    expect((await POST(makeRequest(validPayload))).status).toBe(401);

    h.canAcceptPayments.mockReturnValueOnce(false);
    expect((await POST(makeRequest(validPayload))).status).toBe(503);

    h.rateLimit.mockReturnValueOnce(false);
    expect((await POST(makeRequest(validPayload))).status).toBe(429);
  });

  it("rejects invalid shipping inputs and creates a gateway payment on valid checkout", async () => {
    const bad = await POST(
      makeRequest({
        ...validPayload,
        shipping: { ...validPayload.shipping, recipientPhone: "1234" },
      }),
    );
    expect(bad.status).toBe(400);
    expect(h.createPayableShopOrder).not.toHaveBeenCalled();

    const ok = await POST(makeRequest(validPayload));
    expect(ok.status).toBe(200);
    expect(h.createPayableShopOrder).toHaveBeenCalledWith(
      "user-1",
      validPayload.items,
      expect.objectContaining({
        shippingMethod: "pishtaz",
        recipientPhone: "09123456789",
        postalCode: "1234567890",
      }),
      { couponCode: undefined },
    );
    expect(h.createPendingShopPayment).toHaveBeenCalledWith({
      userId: "user-1",
      shopOrderId: "order-1",
      amount: 925_000,
      currency: "IRT",
      provider: "mock",
    });
    expect(h.createPayment).toHaveBeenCalledWith(
      925_000,
      "IRT",
      "https://byte.test/api/payments/callback?ref=BYTE-PAY-1",
      { description: "خرید از فروشگاه بایت" },
    );
    expect(await ok.json()).toEqual({
      orderRef: "BYTE-PAY-1",
      shopOrderRef: "BYTE-P-1",
      redirectUrl: "https://gateway.test/pay/auth-123",
      status: "pending",
      pricing: {
        originalSubtotalToman: "850000",
        clubDiscountPct: 0,
        clubDiscountToman: "0",
        couponCode: null,
        couponDiscountToman: "0",
        shippingAmountToman: "75000",
        totalAmountToman: "925000",
      },
    });
  });

  it("forwards optional couponCode and maps invalid_coupon to 400", async () => {
    h.createPayableShopOrder.mockRejectedValueOnce(new ShopOrderDraftError("invalid_coupon", "expired"));
    const invalid = await POST(makeRequest({ ...validPayload, couponCode: "OLD10" }));
    expect(invalid.status).toBe(400);
    expect(h.createPayableShopOrder).toHaveBeenCalledWith(
      "user-1",
      validPayload.items,
      expect.any(Object),
      { couponCode: "OLD10" },
    );
    expect(await invalid.json()).toEqual({ error: "invalid_coupon", reason: "expired" });
  });

  it("returns 409 for catalog conflicts and 502 with orderRef on ambiguous gateway failures", async () => {
    h.createPayableShopOrder.mockRejectedValueOnce(new ShopOrderDraftError("stock_unavailable"));
    const conflict = await POST(makeRequest(validPayload));
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toEqual({ error: "stock_unavailable" });

    h.createPayment.mockRejectedValueOnce(new Error("timeout"));
    const gatewayFail = await POST(makeRequest(validPayload));
    expect(gatewayFail.status).toBe(502);
    expect(h.setPaymentReconciliationError).toHaveBeenCalledWith("BYTE-PAY-1", "gateway_start_unknown");
    expect(await gatewayFail.json()).toEqual({
      error: "payment_status_unknown",
      orderRef: "BYTE-PAY-1",
    });
  });
});
