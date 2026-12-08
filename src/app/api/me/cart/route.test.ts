import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ gate: vi.fn(), rateLimit: vi.fn(), get: vi.fn(), apply: vi.fn() }));
vi.mock("@/lib/me-guard", () => ({ requireLiveMe: h.gate }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: h.rateLimit,
  rateLimitAsync: (...args: unknown[]) => Promise.resolve((h.rateLimit as (...a: unknown[]) => boolean)(...args)),
}));
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }));
vi.mock("@/lib/repositories/shop-cart", () => ({
  getMyShopCart: h.get,
  applyShopCartRequest: h.apply,
  ShopCartError: class ShopCartError extends Error {
    code: string;
    currentPriceToman?: string;
    constructor(code: string, currentPriceToman?: string) { super(code); this.code = code; this.currentPriceToman = currentPriceToman; }
  },
}));

import { GET, POST } from "./route";
import { ShopCartError } from "@/lib/repositories/shop-cart";

const body = (value: unknown) => new Request("http://byte.test/api/me/cart", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value),
});

describe("/api/me/cart", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.gate.mockResolvedValue({ ok: true, userId: "user-1", sver: 3 });
    h.rateLimit.mockReturnValue(true);
    h.get.mockResolvedValue({ revision: 1, items: [{ slug: "scale", qty: 2 }], ignoredSlugs: [] });
    h.apply.mockResolvedValue({ revision: 2, items: [{ slug: "scale", qty: 3 }], ignoredSlugs: [] });
  });

  it("returns private account-only cart data", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(h.get).toHaveBeenCalledWith("user-1");
  });

  it("rejects guests, malformed requests, duplicate merge slugs and client prices", async () => {
    h.gate.mockResolvedValueOnce({ ok: false, res: new Response(null, { status: 401 }) });
    expect((await POST(body({ action: "add", requestId: "bd61e216-37b8-4815-b12c-40191cbc286d", slug: "scale", qty: 1 }))).status).toBe(401);
    expect(h.apply).not.toHaveBeenCalled();

    expect((await POST(body({ action: "add", requestId: "bad", slug: "scale", qty: 1 }))).status).toBe(400);
    expect((await POST(body({ action: "merge", requestId: "bd61e216-37b8-4815-b12c-40191cbc286d", items: [
      { slug: "scale", qty: 1 }, { slug: "scale", qty: 2 },
    ] }))).status).toBe(400);
    expect((await POST(body({ action: "add", requestId: "bd61e216-37b8-4815-b12c-40191cbc286d", slug: "scale", qty: 1, price: 1 }))).status).toBe(400);
    expect(h.apply).not.toHaveBeenCalled();
  });

  it("passes a bounded idempotent intent to the server and handles unavailable items", async () => {
    const request = { action: "add", requestId: "bd61e216-37b8-4815-b12c-40191cbc286d", slug: "scale", qty: 1 };
    const response = await POST(body(request));
    expect(response.status).toBe(200);
    expect(h.apply).toHaveBeenCalledWith("user-1", request);

    h.apply.mockRejectedValueOnce(new ShopCartError("cart_item_unavailable"));
    const unavailable = await POST(body(request));
    expect(unavailable.status).toBe(409);
    expect(await unavailable.json()).toEqual({ error: "cart_item_unavailable" });

    h.apply.mockRejectedValueOnce(new ShopCartError("price_review_required", "520000"));
    const priceReview = await POST(body({ action: "accept-price", requestId: "17b4819c-bb59-4dd1-abf8-90651b1996eb", slug: "scale", expectedPriceToman: "450000" }));
    expect(priceReview.status).toBe(409);
    expect(await priceReview.json()).toEqual({ error: "price_review_required", currentPriceToman: "520000" });
  });

  it("accepts a guest price snapshot only on merge; product mutation prices remain forbidden", async () => {
    const merged = await POST(body({
      action: "merge", requestId: "5c98e3c5-2b4c-4504-a180-7c02eddb07e4",
      items: [{ slug: "scale", qty: 2, unitPriceToman: "450000" }],
    }));
    expect(merged.status).toBe(200);
    expect(h.apply).toHaveBeenCalledWith("user-1", expect.objectContaining({
      action: "merge", items: [{ slug: "scale", qty: 2, unitPriceToman: "450000" }],
    }));
    expect((await POST(body({ action: "add", requestId: "411a064f-c940-4082-90c0-6aeb5e4e9f85", slug: "scale", qty: 1, unitPriceToman: "1" }))).status).toBe(400);
    expect((await POST(body({ action: "accept-price", requestId: "f5891e3f-898c-4e5a-942f-c1f39211b31c", slug: "scale", expectedPriceToman: "0" }))).status).toBe(400);
  });
});
