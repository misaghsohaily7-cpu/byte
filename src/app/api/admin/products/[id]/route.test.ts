import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ guard: vi.fn(), update: vi.fn(), revalidate: vi.fn() }));
vi.mock("@/lib/admin-guard", () => ({ requirePanel: h.guard }));
vi.mock("@/lib/repositories/products", () => ({
  deleteAdminProduct: vi.fn(),
  getAdminProduct: vi.fn(),
  updateAdminProduct: h.update,
}));
vi.mock("@/lib/revalidate-content", () => ({ revalidateContent: h.revalidate }));

import { PATCH } from "./route";

const request = (stockQuantity: unknown) => new Request("http://byte.test/api/admin/products/product-1", {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ stockQuantity }),
});

describe("admin product stock quantity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.guard.mockResolvedValue({ ok: true, userId: "admin-1", sver: 1 });
    h.update.mockResolvedValue(true);
  });

  it("accepts a non-negative integer or null to disable quantity tracking", async () => {
    expect((await PATCH(request(0), { params: Promise.resolve({ id: "product-1" }) })).status).toBe(200);
    expect(h.update).toHaveBeenCalledWith("product-1", { stockQuantity: 0 }, "admin-1");
    expect((await PATCH(request(null), { params: Promise.resolve({ id: "product-1" }) })).status).toBe(200);
    expect(h.update).toHaveBeenLastCalledWith("product-1", { stockQuantity: null }, "admin-1");
  });

  it("rejects fractional and out-of-range quantities", async () => {
    expect((await PATCH(request(1.5), { params: Promise.resolve({ id: "product-1" }) })).status).toBe(400);
    expect((await PATCH(request(-1), { params: Promise.resolve({ id: "product-1" }) })).status).toBe(400);
    expect((await PATCH(request(2_147_483_648), { params: Promise.resolve({ id: "product-1" }) })).status).toBe(400);
    expect(h.update).not.toHaveBeenCalled();
  });

  it("returns conflict when the quantity would invalidate active holds", async () => {
    h.update.mockRejectedValueOnce(new Error("stock_below_reserved"));
    const response = await PATCH(request(1), { params: Promise.resolve({ id: "product-1" }) });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "stock_below_reserved" });
  });
});
