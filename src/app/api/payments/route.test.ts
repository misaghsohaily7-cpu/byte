import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  requireLiveMe: vi.fn(),
  canAcceptPayments: vi.fn(),
  getProvider: vi.fn(),
  rateLimit: vi.fn(),
  createPendingPayment: vi.fn(),
  setPaymentGatewayRef: vi.fn(),
  getPaymentByOrderRef: vi.fn(),
  settlePaymentFromPending: vi.fn(),
  getSellablePlan: vi.fn(),
  recordClubEvent: vi.fn(),
  createPayment: vi.fn(),
  validateCouponForCheckout: vi.fn(),
  tryIncrementCouponRedemption: vi.fn(),
}));

vi.mock("@/lib/me-guard", () => ({ requireLiveMe: h.requireLiveMe }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: h.rateLimit,
  rateLimitAsync: (...args: unknown[]) => Promise.resolve((h.rateLimit as (...a: unknown[]) => boolean)(...args)),
}));
vi.mock("@/lib/payments", () => ({ canAcceptPayments: h.canAcceptPayments, getProvider: h.getProvider }));
vi.mock("@/lib/repositories/payments", () => ({
  createPendingPayment: h.createPendingPayment,
  setPaymentGatewayRef: h.setPaymentGatewayRef,
  getPaymentByOrderRef: h.getPaymentByOrderRef,
  settlePaymentFromPending: h.settlePaymentFromPending,
}));
vi.mock("@/lib/repositories/members", () => ({ getSellablePlan: h.getSellablePlan, recordClubEvent: h.recordClubEvent }));
vi.mock("@/lib/repositories/coupons", () => ({
  validateCouponForCheckout: h.validateCouponForCheckout,
  tryIncrementCouponRedemption: h.tryIncrementCouponRedemption,
}));

import { POST } from "./route";

describe("POST /api/payments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXTAUTH_URL = "https://byte.test";
    h.requireLiveMe.mockResolvedValue({ ok: true, userId: "user-1" });
    h.canAcceptPayments.mockReturnValue(true);
    h.rateLimit.mockReturnValue(true);
    h.getSellablePlan.mockResolvedValue({
      id: "club-monthly",
      nameFa: "بایت‌کلاب",
      nameEn: "BYTE Club",
      priceAmount: 149_000,
      currency: "IRT",
      interval: "monthly",
      accessLevel: "club",
    });
    h.createPendingPayment.mockResolvedValue({ orderRef: "BYTE-ORDER-1", amount: 149_000, currency: "IRT", status: "pending" });
    h.createPayment.mockResolvedValue({ paymentRef: "gateway-authority", redirectUrl: "https://gateway.test/pay" });
    h.getProvider.mockReturnValue({ name: "mock", createPayment: h.createPayment });
  });

  it("uses only the database plan amount even if the browser sends a tampered amount", async () => {
    const response = await POST(new Request("https://byte.test/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ planId: "club-monthly", amount: 1, currency: "USD", periodDays: 1 }),
    }));
    expect(response.status).toBe(200);
    expect(h.createPendingPayment).toHaveBeenCalledWith(expect.objectContaining({ amount: 149_000, currency: "IRT" }));
    expect(h.createPayment).toHaveBeenCalledWith(149_000, "IRT", expect.stringContaining("/api/payments/callback?ref=BYTE-ORDER-1"));
  });

  it("does not start checkout for a plan the server marks unsellable", async () => {
    h.getSellablePlan.mockResolvedValue(null);
    const response = await POST(new Request("https://byte.test/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ planId: "pro-monthly" }),
    }));
    expect(response.status).toBe(404);
    expect(h.createPendingPayment).not.toHaveBeenCalled();
    expect(h.createPayment).not.toHaveBeenCalled();
  });

  it("keeps an ambiguous gateway start pending and returns the order reference", async () => {
    h.createPayment.mockRejectedValue(new Error("gateway timeout"));
    const response = await POST(new Request("https://byte.test/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ planId: "club-monthly" }),
    }));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "payment_status_unknown", orderRef: "BYTE-ORDER-1" });
    expect(h.settlePaymentFromPending).not.toHaveBeenCalled();
  });

  it("applies a valid club coupon server-authoritatively and rejects invalid coupons", async () => {
    h.validateCouponForCheckout.mockResolvedValueOnce({
      valid: false,
      discountToman: BigInt(0),
      labelFa: "",
      labelEn: "",
      reason: "expired",
    });
    const invalidRes = await POST(new Request("https://byte.test/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ planId: "club-monthly", couponCode: "OLD" }),
    }));
    expect(invalidRes.status).toBe(400);
    expect(await invalidRes.json()).toEqual({ error: "invalid_coupon", reason: "expired" });

    h.validateCouponForCheckout.mockResolvedValueOnce({
      valid: true,
      coupon: { code: "CLUB20", maxRedemptions: 50 },
      discountToman: BigInt(29_800),
      labelFa: "۲۰٪ تخفیف",
      labelEn: "20% off",
    });
    h.tryIncrementCouponRedemption.mockResolvedValueOnce(true);
    h.createPendingPayment.mockResolvedValueOnce({
      orderRef: "BYTE-ORDER-2",
      amount: 119_200,
      currency: "IRT",
      status: "pending",
    });

    const okRes = await POST(new Request("https://byte.test/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ planId: "club-monthly", couponCode: "club20" }),
    }));
    expect(okRes.status).toBe(200);
    expect(h.createPendingPayment).toHaveBeenCalledWith(expect.objectContaining({ amount: 119_200, currency: "IRT" }));
    expect(await okRes.json()).toMatchObject({ couponCode: "CLUB20", discountToman: "29800" });
  });
});
