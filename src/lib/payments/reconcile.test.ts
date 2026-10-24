import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  getProviderByName: vi.fn(),
  getPaymentByOrderRef: vi.fn(),
  getPaymentForVerification: vi.fn(),
  settlePaymentFromPending: vi.fn(),
  verifyPayment: vi.fn(),
}));

vi.mock("@/lib/payments", () => ({ getProviderByName: h.getProviderByName }));
vi.mock("@/lib/repositories/payments", () => ({
  getPaymentByOrderRef: h.getPaymentByOrderRef,
  getPaymentForVerification: h.getPaymentForVerification,
  settlePaymentFromPending: h.settlePaymentFromPending,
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
});
