import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ listDuePaymentReconciliations: vi.fn(), reconcilePayment: vi.fn() }));
vi.mock("@/lib/repositories/payments", () => ({ listDuePaymentReconciliations: h.listDuePaymentReconciliations }));
vi.mock("@/lib/payments/reconcile", () => ({ reconcilePayment: h.reconcilePayment }));

import { POST } from "./route";

describe("scheduled payment reconciliation endpoint", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.BYTE_RECONCILE_SECRET = "test-only-scheduler-secret";
    h.listDuePaymentReconciliations.mockResolvedValue(["BYTE-DUE-1"]);
    h.reconcilePayment.mockResolvedValue({ payment: { status: "paid" }, error: null });
  });

  it("rejects unauthenticated callers without querying the queue", async () => {
    const response = await POST(new Request("https://byte.test/api/internal/payments/reconcile", { method: "POST" }));
    expect(response.status).toBe(401);
    expect(h.listDuePaymentReconciliations).not.toHaveBeenCalled();
  });

  it("processes a bounded due batch with no response caching", async () => {
    const response = await POST(new Request("https://byte.test/api/internal/payments/reconcile", {
      method: "POST", headers: { authorization: "Bearer test-only-scheduler-secret" },
    }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ selected: 1, verified: 1, pending: 0, failed: 0 });
  });
});
