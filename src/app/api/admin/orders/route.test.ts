import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  listAdminShopOrders: vi.fn(),
  getAdminShopOrdersSummary: vi.fn(),
  updateAdminFirstPartyFulfillment: vi.fn(),
}));

vi.mock("@/lib/admin-guard", () => ({
  requireAdmin: h.requireAdmin,
}));

vi.mock("@/lib/logger", () => ({
  logError: vi.fn(),
}));

vi.mock("@/lib/repositories/shop-fulfillments", () => ({
  listAdminShopOrders: h.listAdminShopOrders,
  getAdminShopOrdersSummary: h.getAdminShopOrdersSummary,
  updateAdminFirstPartyFulfillment: h.updateAdminFirstPartyFulfillment,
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

describe("/api/admin/orders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.requireAdmin.mockResolvedValue({
      ok: true,
      userId: "admin-1",
      role: "admin",
    });
    h.listAdminShopOrders.mockResolvedValue([
      {
        id: "ord-1",
        orderRef: "BYTE-1001",
        status: "CONFIRMED",
        opsReview: false,
        hasFirstPartyFulfillment: true,
      },
    ]);
    h.getAdminShopOrdersSummary.mockResolvedValue({
      totalOrders: 5,
      readyFirstPartyCount: 2,
      shippedCount: 2,
      opsReviewCount: 1,
    });
    h.updateAdminFirstPartyFulfillment.mockResolvedValue({
      id: "ful-fp-1",
      orderRef: "BYTE-1001",
      status: "SHIPPED",
      carrier: "pishtaz",
      trackingCode: "POST-554433",
    });
  });

  it("guards GET with requireAdmin and lists filtered admin orders with summary", async () => {
    h.requireAdmin.mockResolvedValueOnce({
      ok: false,
      res: new Response(null, { status: 403 }),
    });
    const denied = await GET(new Request("https://byte.test/api/admin/orders"));
    expect(denied.status).toBe(403);
    expect(h.listAdminShopOrders).not.toHaveBeenCalled();

    const res = await GET(
      new Request("https://byte.test/api/admin/orders?filter=first_party&status=PAID&limit=50"),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(h.listAdminShopOrders).toHaveBeenCalledWith({
      filter: "first_party",
      status: "PAID",
      limit: 50,
    });
    expect(await res.json()).toMatchObject({
      orders: [{ id: "ord-1", orderRef: "BYTE-1001" }],
      summary: { totalOrders: 5, readyFirstPartyCount: 2, shippedCount: 2, opsReviewCount: 1 },
    });
  });

  it("guards PATCH with requireAdmin, validates body, updates first-party fulfillment, and maps errors", async () => {
    h.requireAdmin.mockResolvedValueOnce({
      ok: false,
      res: new Response(null, { status: 401 }),
    });
    const unauth = await PATCH(
      new Request("https://byte.test/api/admin/orders/ful-fp-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "PREPARING" }),
      }),
      { params: Promise.resolve({ id: "ful-fp-1" }) },
    );
    expect(unauth.status).toBe(401);
    expect(h.updateAdminFirstPartyFulfillment).not.toHaveBeenCalled();

    const invalid = await PATCH(
      new Request("https://byte.test/api/admin/orders/ful-fp-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "PAID" }),
      }),
      { params: Promise.resolve({ id: "ful-fp-1" }) },
    );
    expect(invalid.status).toBe(400);

    const ok = await PATCH(
      new Request("https://byte.test/api/admin/orders/ful-fp-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "SHIPPED",
          carrier: "pishtaz",
          trackingCode: "POST-554433",
        }),
      }),
      { params: Promise.resolve({ id: "ful-fp-1" }) },
    );
    expect(ok.status).toBe(200);
    expect(h.updateAdminFirstPartyFulfillment).toHaveBeenCalledWith("ful-fp-1", {
      status: "SHIPPED",
      carrier: "pishtaz",
      trackingCode: "POST-554433",
    });
    expect(await ok.json()).toMatchObject({
      fulfillment: { id: "ful-fp-1", status: "SHIPPED", trackingCode: "POST-554433" },
    });

    h.updateAdminFirstPartyFulfillment.mockRejectedValueOnce(
      new PartnerFulfillmentError("tracking_required"),
    );
    const noTracking = await PATCH(
      new Request("https://byte.test/api/admin/orders/ful-fp-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "SHIPPED" }),
      }),
      { params: Promise.resolve({ id: "ful-fp-1" }) },
    );
    expect(noTracking.status).toBe(400);
    expect(await noTracking.json()).toEqual({ error: "tracking_required" });

    h.updateAdminFirstPartyFulfillment.mockRejectedValueOnce(
      new PartnerFulfillmentError("invalid_transition"),
    );
    const conflict = await PATCH(
      new Request("https://byte.test/api/admin/orders/ful-fp-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "DELIVERED" }),
      }),
      { params: Promise.resolve({ id: "ful-fp-1" }) },
    );
    expect(conflict.status).toBe(409);

    h.updateAdminFirstPartyFulfillment.mockRejectedValueOnce(
      new PartnerFulfillmentError("not_found"),
    );
    const missing = await PATCH(
      new Request("https://byte.test/api/admin/orders/ful-partner-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "PREPARING" }),
      }),
      { params: Promise.resolve({ id: "ful-partner-1" }) },
    );
    expect(missing.status).toBe(404);
  });
});
