import { beforeEach, describe, expect, it, vi } from "vitest";

const release = vi.hoisted(() => vi.fn());
vi.mock("@/lib/repositories/shop-orders", () => ({
  releaseExpiredShopInventoryReservations: release,
}));

import { POST } from "./route";

describe("internal inventory expiry job", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.BYTE_INVENTORY_SECRET = "test-inventory-job-secret";
    release.mockResolvedValue({ selected: 2, released: 2, releasedUnits: 4, missingTargets: 0 });
  });

  it("fails closed when the scheduler secret is absent", async () => {
    delete process.env.BYTE_INVENTORY_SECRET;
    const response = await POST(new Request("http://byte.test/api/internal/shop-inventory/expire", { method: "POST" }));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "scheduler_not_configured" });
    expect(release).not.toHaveBeenCalled();
  });

  it("rejects an invalid bearer secret", async () => {
    const response = await POST(new Request("http://byte.test/api/internal/shop-inventory/expire", {
      method: "POST", headers: { authorization: "Bearer wrong" },
    }));
    expect(response.status).toBe(401);
    expect(release).not.toHaveBeenCalled();
  });

  it("runs a bounded expiry pass and disables caching", async () => {
    const response = await POST(new Request("http://byte.test/api/internal/shop-inventory/expire", {
      method: "POST", headers: { authorization: "Bearer test-inventory-job-secret" },
    }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ selected: 2, released: 2, releasedUnits: 4, missingTargets: 0 });
    expect(release).toHaveBeenCalledOnce();
  });
});
