import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  canAcceptPayments: vi.fn(),
  getProvider: vi.fn(),
  getPaymentByOrderRef: vi.fn(),
  settlePaymentFromPending: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("next/navigation", () => ({ notFound: h.notFound }));
vi.mock("@/lib/payments", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/payments")>();
  return {
    ...actual,
    canAcceptPayments: h.canAcceptPayments,
    getProvider: h.getProvider,
  };
});
vi.mock("@/lib/repositories/payments", () => ({
  getPaymentByOrderRef: h.getPaymentByOrderRef,
  settlePaymentFromPending: h.settlePaymentFromPending,
}));

import { MockProvider, ZarinPalProvider } from "@/lib/payments";
import { POST } from "./route";
import MockPaymentNewPage from "@/app/(site)/payments/mock/new/page";
import MockCheckoutPage from "@/app/(site)/payments/mock/checkout/page";

function makeSettleRequest(ref: string, outcome: string) {
  const form = new FormData();
  form.set("ref", ref);
  form.set("outcome", outcome);
  return new Request("https://byte.test/api/payments/mock/settle", {
    method: "POST",
    body: form,
  });
}

describe("mock payment settle route and mock pages fail-closed guards", () => {
  const originalEnv = { ...process.env };

  function setNodeEnv(value: string) {
    (process.env as Record<string, string | undefined>).NODE_ENV = value;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    setNodeEnv("test");
    h.canAcceptPayments.mockReturnValue(true);
    h.getProvider.mockReturnValue(new MockProvider());
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("returns 404 mock_only in production before calling getProvider", async () => {
    setNodeEnv("production");
    const res = await POST(makeSettleRequest("BYTE-TEST-123456", "paid"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "mock_only" });
    expect(h.getProvider).not.toHaveBeenCalled();
  });

  it("returns 404 mock_only when canAcceptPayments() is false before calling getProvider", async () => {
    h.canAcceptPayments.mockReturnValue(false);
    const res = await POST(makeSettleRequest("BYTE-TEST-123456", "paid"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "mock_only" });
    expect(h.getProvider).not.toHaveBeenCalled();
  });

  it("returns 404 mock_only when active provider is not MockProvider", async () => {
    h.getProvider.mockReturnValue(new ZarinPalProvider());
    const res = await POST(makeSettleRequest("BYTE-TEST-123456", "paid"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "mock_only" });
    expect(h.getPaymentByOrderRef).not.toHaveBeenCalled();
  });

  it("returns 404 mock_only when the payment row belongs to another provider such as zarinpal", async () => {
    h.getPaymentByOrderRef.mockResolvedValue({
      orderRef: "BYTE-ZP-123456",
      userId: "user-1",
      amount: 149_000,
      currency: "IRT",
      status: "pending",
      provider: "zarinpal",
      providerRef: null,
      planNameFa: null,
      planNameEn: null,
      planInterval: null,
      createdAt: new Date().toISOString(),
      membershipPeriod: null,
    });
    const res = await POST(makeSettleRequest("BYTE-ZP-123456", "paid"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "mock_only" });
    expect(h.settlePaymentFromPending).not.toHaveBeenCalled();
  });

  it("calls notFound() on /payments/mock/new and /payments/mock/checkout in production or when payments are disabled", async () => {
    setNodeEnv("production");
    expect(() => MockPaymentNewPage()).toThrow("NEXT_NOT_FOUND");
    await expect(MockCheckoutPage({ searchParams: Promise.resolve({ ref: "BYTE-1" }) })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(h.getPaymentByOrderRef).not.toHaveBeenCalled();

    setNodeEnv("test");
    h.canAcceptPayments.mockReturnValue(false);
    expect(() => MockPaymentNewPage()).toThrow("NEXT_NOT_FOUND");
    await expect(MockCheckoutPage({ searchParams: Promise.resolve({ ref: "BYTE-1" }) })).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
