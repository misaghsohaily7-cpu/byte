import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ gate: vi.fn(), rateLimit: vi.fn(), createDraft: vi.fn() }));

vi.mock("@/lib/me-guard", () => ({ requireLiveMe: h.gate }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: h.rateLimit,
  rateLimitAsync: (...args: unknown[]) => Promise.resolve((h.rateLimit as (...a: unknown[]) => boolean)(...args)),
}));
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }));
vi.mock("@/lib/repositories/shop-orders", () => ({
  createShopOrderDraft: h.createDraft,
  ShopOrderDraftError: class ShopOrderDraftError extends Error {
    code: string;
    constructor(code: string) { super(code); this.code = code; }
  },
}));

import { POST } from "./route";
import { ShopOrderDraftError } from "@/lib/repositories/shop-orders";

const makeRequest = (body: unknown) => new Request("http://byte.test/api/me/shop-orders", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

describe("POST /api/me/shop-orders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.gate.mockResolvedValue({ ok: true, userId: "account-1", sver: 2 });
    h.rateLimit.mockReturnValue(true);
    h.createDraft.mockResolvedValue({
      id: "order-1", orderRef: "BYTE-P-test", status: "DRAFT", paymentStatus: "NOT_STARTED",
      currency: "TOMAN", subtotalAmountToman: BigInt(1700000), shippingAmountToman: null,
      totalAmountToman: null, createdAt: new Date("2026-10-30T00:00:00.000Z"),
      items: [{ productSlug: "scale", unitPriceAmountToman: BigInt(850000), quantity: 2, lineTotalAmountToman: BigInt(1700000) }],
    });
  });

  it("creates an authenticated private draft and serializes exact Toman amounts", async () => {
    const response = await POST(makeRequest({ items: [{ productId: "product-1", quantity: 2 }] }));
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(h.createDraft).toHaveBeenCalledWith("account-1", [{ productId: "product-1", quantity: 2 }]);
    expect(await response.json()).toMatchObject({ order: {
      subtotalAmountToman: "1700000", shippingAmountToman: null, totalAmountToman: null,
      items: [{ unitPriceAmountToman: "850000", lineTotalAmountToman: "1700000" }],
    } });
  });

  it("rejects guest, duplicate, invalid quantity, and client-supplied price inputs", async () => {
    h.gate.mockResolvedValueOnce({ ok: false, res: new Response(null, { status: 401 }) });
    expect((await POST(makeRequest({ items: [{ productId: "p", quantity: 1 }] }))).status).toBe(401);
    expect(h.createDraft).not.toHaveBeenCalled();

    expect((await POST(makeRequest({ items: [
      { productId: "p", quantity: 1 }, { productId: "p", quantity: 2 },
    ] }))).status).toBe(400);
    expect((await POST(makeRequest({ items: [{ productId: "p", quantity: 1.5 }] }))).status).toBe(400);
    expect((await POST(makeRequest({ items: [{ productId: "p", quantity: 1, priceAmountToman: 1 }] }))).status).toBe(400);
    expect(h.createDraft).not.toHaveBeenCalled();
  });

  it("fails closed on rate limits and returns explicit catalog conflicts", async () => {
    h.rateLimit.mockReturnValueOnce(false);
    expect((await POST(makeRequest({ items: [{ productId: "p", quantity: 1 }] }))).status).toBe(429);
    h.createDraft.mockRejectedValueOnce(new ShopOrderDraftError("price_review_required"));
    const response = await POST(makeRequest({ items: [{ productId: "p", quantity: 1 }] }));
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "price_review_required" });
    h.createDraft.mockRejectedValueOnce(new ShopOrderDraftError("stock_unavailable"));
    const stockResponse = await POST(makeRequest({ items: [{ productId: "p", quantity: 1 }] }));
    expect(stockResponse.status).toBe(409);
    expect(await stockResponse.json()).toEqual({ error: "stock_unavailable" });
  });
});
