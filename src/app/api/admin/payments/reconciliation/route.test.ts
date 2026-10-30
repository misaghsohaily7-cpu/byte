import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  reconcilePayment: vi.fn(),
  getPaymentForVerification: vi.fn(),
  listPaymentReconciliationQueue: vi.fn(),
  recordMembershipAudit: vi.fn(),
}));

vi.mock("@/lib/admin-guard", () => ({ requireAdmin: h.requireAdmin }));
vi.mock("@/lib/payments/reconcile", () => ({ reconcilePayment: h.reconcilePayment }));
vi.mock("@/lib/repositories/payments", () => ({ getPaymentForVerification: h.getPaymentForVerification, listPaymentReconciliationQueue: h.listPaymentReconciliationQueue }));
vi.mock("@/lib/repositories/members", () => ({ recordMembershipAudit: h.recordMembershipAudit }));

import { GET, POST } from "./route";

describe("admin payment reconciliation queue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.requireAdmin.mockResolvedValue({ ok: true, userId: "admin-user" });
    h.listPaymentReconciliationQueue.mockResolvedValue([]);
    h.getPaymentForVerification.mockResolvedValue({ orderRef: "BYTE-QUEUE-1", status: "pending", reconciliationAttempts: 2 });
    h.reconcilePayment.mockResolvedValue({ payment: { status: "paid" }, error: null });
  });

  it("keeps the operational queue admin-only", async () => {
    h.requireAdmin.mockResolvedValueOnce({ ok: false, res: Response.json({ error: "forbidden" }, { status: 403 }) });
    const response = await GET();
    expect(response.status).toBe(403);
    expect(h.listPaymentReconciliationQueue).not.toHaveBeenCalled();
  });

  it("lists pending checkouts privately without caching", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toEqual({ payments: [] });
  });

  it("requires a pending order and performs a forced, audited verification", async () => {
    const response = await POST(new Request("https://byte.test/api/admin/payments/reconciliation", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ orderRef: "BYTE-QUEUE-1" }),
    }));
    expect(response.status).toBe(200);
    expect(h.reconcilePayment).toHaveBeenCalledWith("BYTE-QUEUE-1", undefined, { force: true });
    expect(h.recordMembershipAudit).toHaveBeenCalledWith(expect.objectContaining({ actorId: "admin-user", action: "payment_reconciliation_retry" }));
  });

  it("does not reconcile a terminal payment", async () => {
    h.getPaymentForVerification.mockResolvedValueOnce({ orderRef: "BYTE-QUEUE-1", status: "paid", reconciliationAttempts: 1 });
    const response = await POST(new Request("https://byte.test/api/admin/payments/reconciliation", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ orderRef: "BYTE-QUEUE-1" }),
    }));
    expect(response.status).toBe(409);
    expect(h.reconcilePayment).not.toHaveBeenCalled();
  });
});
