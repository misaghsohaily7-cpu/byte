import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  getProviderByName: vi.fn(),
  getPaymentByOrderRef: vi.fn(),
  getPaymentForVerification: vi.fn(),
  settlePaymentFromPending: vi.fn(),
  verifyPayment: vi.fn(),
  claimPaymentReconciliation: vi.fn(),
  finishPaymentReconciliation: vi.fn(),
  setPaymentReconciliationError: vi.fn(),
}));

vi.mock("@/lib/payments", () => ({ getProviderByName: h.getProviderByName }));
vi.mock("@/lib/repositories/payments", () => ({
  getPaymentByOrderRef: h.getPaymentByOrderRef,
  getPaymentForVerification: h.getPaymentForVerification,
  settlePaymentFromPending: h.settlePaymentFromPending,
  claimPaymentReconciliation: h.claimPaymentReconciliation,
  finishPaymentReconciliation: h.finishPaymentReconciliation,
  setPaymentReconciliationError: h.setPaymentReconciliationError,
}));

import { reconcilePayment } from "./reconcile";

describe("reconcilePayment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.getPaymentForVerification.mockResolvedValue({
      orderRef: "BYTE-1",
      status: "pending",
      provider: "zarinpal",
      amount: 149_000,
      currency: "IRT",
      gatewayRef: "authority-saved-on-server",
    });
    h.verifyPayment.mockResolvedValue({ paid: true, providerRef: "receipt-1", raw: { outcome: "paid" } });
    h.getProviderByName.mockReturnValue({ verifyPayment: h.verifyPayment });
    h.settlePaymentFromPending.mockResolvedValue({ orderRef: "BYTE-1", status: "paid" });
    h.getPaymentByOrderRef.mockResolvedValue({ orderRef: "BYTE-1", status: "paid" });
    h.claimPaymentReconciliation.mockResolvedValue({ token: "lease-token", now: new Date("2026-10-30T09:00:00.000Z") });
    h.finishPaymentReconciliation.mockResolvedValue(true);
    h.setPaymentReconciliationError.mockResolvedValue(true);
  });

  it("verifies with the persisted order amount and currency", async () => {
    await reconcilePayment("BYTE-1", { authority: "authority-saved-on-server", status: "OK" });
    expect(h.verifyPayment).toHaveBeenCalledWith("authority-saved-on-server", 149_000, "IRT");
    expect(h.settlePaymentFromPending).toHaveBeenCalledWith("BYTE-1", expect.objectContaining({ paid: true }));
  });

  it("does not verify a callback whose authority differs from the stored one", async () => {
    const result = await reconcilePayment("BYTE-1", { authority: "attacker-value", status: "OK" });
    expect(result.error).toBe("authority_mismatch");
    expect(h.verifyPayment).not.toHaveBeenCalled();
    expect(h.settlePaymentFromPending).not.toHaveBeenCalled();
  });

  it("records a bounded retry after provider verification times out", async () => {
    h.verifyPayment.mockRejectedValueOnce(new Error("private gateway response"));
    await expect(reconcilePayment("BYTE-1", { authority: "authority-saved-on-server", status: "OK" })).rejects.toThrow();
    expect(h.finishPaymentReconciliation).toHaveBeenCalledWith("BYTE-1", "lease-token", {
      error: "provider_or_settlement_unavailable",
      now: new Date("2026-10-30T09:00:00.000Z"),
    });
  });

  it("does not start another verification while a durable lease is held", async () => {
    h.claimPaymentReconciliation.mockResolvedValueOnce(null);
    h.getPaymentForVerification.mockResolvedValueOnce({
      orderRef: "BYTE-1", status: "pending", provider: "zarinpal", amount: 149_000,
      currency: "IRT", gatewayRef: "authority-saved-on-server", reconciliationAttempts: 1,
    });
    const result = await reconcilePayment("BYTE-1", { authority: "authority-saved-on-server", status: "OK" });
    expect(result.error).toBe("reconciliation_busy_or_not_due");
    expect(h.verifyPayment).not.toHaveBeenCalled();
  });

  it("labels a checkout without a provider authority for operator review", async () => {
    h.getPaymentForVerification.mockResolvedValueOnce({
      orderRef: "BYTE-1", status: "pending", provider: "zarinpal", amount: 149_000,
      currency: "IRT", gatewayRef: null, reconciliationAttempts: 0,
    });
    const result = await reconcilePayment("BYTE-1");
    expect(result.error).toBe("authority_missing");
    expect(h.setPaymentReconciliationError).toHaveBeenCalledWith("BYTE-1", "authority_missing");
    expect(h.verifyPayment).not.toHaveBeenCalled();
  });

  it("preserves a provider-confirmed cancellation outcome", async () => {
    h.verifyPayment.mockResolvedValueOnce({ paid: false, providerRef: null, raw: { outcome: "failed" } });
    h.settlePaymentFromPending.mockResolvedValueOnce({ orderRef: "BYTE-1", status: "cancelled" });
    h.getPaymentByOrderRef.mockResolvedValueOnce({ orderRef: "BYTE-1", status: "cancelled" });
    await reconcilePayment("BYTE-1", { authority: "authority-saved-on-server", status: "NOK" });
    expect(h.settlePaymentFromPending).toHaveBeenCalledWith("BYTE-1", expect.objectContaining({ paid: false, rawOutcome: "cancelled" }));
  });

  it("verifies Zibal callbacks with matching trackId and preserves success=0 cancellation", async () => {
    h.getPaymentForVerification.mockResolvedValueOnce({
      orderRef: "BYTE-Z-1",
      status: "pending",
      provider: "zibal",
      amount: 250_000,
      currency: "IRT",
      gatewayRef: "391827465",
    });
    const mismatch = await reconcilePayment("BYTE-Z-1", { authority: "999999", status: "1" });
    expect(mismatch.error).toBe("authority_mismatch");
    expect(h.verifyPayment).not.toHaveBeenCalled();

    h.getPaymentForVerification.mockResolvedValueOnce({
      orderRef: "BYTE-Z-1",
      status: "pending",
      provider: "zibal",
      amount: 250_000,
      currency: "IRT",
      gatewayRef: "391827465",
    });
    h.verifyPayment.mockResolvedValueOnce({ paid: false, providerRef: null, raw: { outcome: "failed" } });
    await reconcilePayment("BYTE-Z-1", { authority: "391827465", status: "0" });
    expect(h.verifyPayment).toHaveBeenCalledWith("391827465", 250_000, "IRT");
    expect(h.settlePaymentFromPending).toHaveBeenCalledWith("BYTE-Z-1", expect.objectContaining({ paid: false, rawOutcome: "cancelled" }));
  });
});
