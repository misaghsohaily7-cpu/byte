import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  requirePartner: vi.fn(),
  listPartnerFulfillments: vi.fn(),
  getPartnerSalesSummary: vi.fn(),
  updatePartnerFulfillment: vi.fn(),
}));

vi.mock("@/lib/partner-guard", () => ({ requirePartner: h.requirePartner }));
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }));
vi.mock("@/lib/repositories/shop-fulfillments", () => ({
  listPartnerFulfillments: h.listPartnerFulfillments,
  getPartnerSalesSummary: h.getPartnerSalesSummary,
  updatePartnerFulfillment: h.updatePartnerFulfillment,
  PartnerFulfillmentError: class PartnerFulfillmentError extends Error {
    code: string;
    constructor(code: string) {
      super(code);
      this.code = code;
    }
  },
}));

import { PartnerFulfillmentError } from "@/lib/repositories/shop-fulfillments";
import { GET } from "./route";
import { PATCH } from "./[id]/route";

describe("/api/partner/orders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.requirePartner.mockResolvedValue({
      ok: true,
      userId: "user-1",
      partner: { id: "partner-1", businessName: "Bakery Co", slug: "bakery-co" },
    });
    h.listPartnerFulfillments.mockResolvedValue([{ id: "ful-1", status: "PAID" }]);
    h.getPartnerSalesSummary.mockResolvedValue({
      totalOrders: 1,
      pendingFulfillmentCount: 1,
      shippedCount: 0,
      deliveredCount: 0,
      grossSalesToman: "500000",
      commissionToman: "75000",
      netPayoutToman: "425000",
    });
    h.updatePartnerFulfillment.mockResolvedValue({ id: "ful-1", status: "SHIPPED", trackingCode: "123456" });
  });

  it("blocks unapproved or anonymous callers and lists partner orders", async () => {
    h.requirePartner.mockResolvedValueOnce({ ok: false, res: new Response(null, { status: 403 }) });
    const denied = await GET(new Request("https://byte.test/api/partner/orders"));
    expect(denied.status).toBe(403);

    const res = await GET(new Request("https://byte.test/api/partner/orders?status=PAID"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(h.listPartnerFulfillments).toHaveBeenCalledWith("partner-1", "PAID");
    expect(await res.json()).toMatchObject({
      orders: [{ id: "ful-1" }],
      summary: { totalOrders: 1, netPayoutToman: "425000" },
    });
  });

  it("validates and updates fulfillment status and maps repository errors", async () => {
    const badBody = await PATCH(
      new Request("https://byte.test/api/partner/orders/ful-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "PAID" }),
      }),
      { params: Promise.resolve({ id: "ful-1" }) },
    );
    expect(badBody.status).toBe(400);

    const ok = await PATCH(
      new Request("https://byte.test/api/partner/orders/ful-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "SHIPPED", trackingCode: "123456" }),
      }),
      { params: Promise.resolve({ id: "ful-1" }) },
    );
    expect(ok.status).toBe(200);
    expect(h.updatePartnerFulfillment).toHaveBeenCalledWith("partner-1", "ful-1", {
      status: "SHIPPED",
      trackingCode: "123456",
    });

    h.updatePartnerFulfillment.mockRejectedValueOnce(new PartnerFulfillmentError("tracking_required"));
    const trackingErr = await PATCH(
      new Request("https://byte.test/api/partner/orders/ful-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "SHIPPED" }),
      }),
      { params: Promise.resolve({ id: "ful-1" }) },
    );
    expect(trackingErr.status).toBe(400);
    expect(await trackingErr.json()).toEqual({ error: "tracking_required" });

    h.updatePartnerFulfillment.mockRejectedValueOnce(new PartnerFulfillmentError("not_found"));
    const missing = await PATCH(
      new Request("https://byte.test/api/partner/orders/ful-x", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "PREPARING" }),
      }),
      { params: Promise.resolve({ id: "ful-x" }) },
    );
    expect(missing.status).toBe(404);
  });
});
