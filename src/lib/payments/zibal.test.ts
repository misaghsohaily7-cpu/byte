import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canAcceptPayments, getProviderByName, resetProviderCache } from "./index";
import { isZibalConfigured, toZibalGatewayAmount, ZibalProvider } from "./zibal";

describe("Zibal amount conversion & configuration", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    resetProviderCache();
  });

  it("converts Toman to Rial and preserves Rial amounts", () => {
    expect(toZibalGatewayAmount(149_000, "IRT")).toBe(1_490_000);
    expect(toZibalGatewayAmount(1_490_000, "IRR")).toBe(1_490_000);
  });

  it("rejects non-positive, overflowing, or unsupported currency amounts", () => {
    expect(() => toZibalGatewayAmount(0, "IRT")).toThrow("invalid_payment_amount");
    expect(() => toZibalGatewayAmount(-500, "IRT")).toThrow("invalid_payment_amount");
    expect(() => toZibalGatewayAmount(Number.MAX_SAFE_INTEGER, "IRT")).toThrow("invalid_payment_amount");
    expect(() => toZibalGatewayAmount(10_000, "USD")).toThrow("unsupported_payment_currency");
  });

  it("reports configured when ZIBAL_SANDBOX=true or ZIBAL_MERCHANT is set", () => {
    delete process.env.ZIBAL_SANDBOX;
    delete process.env.ZIBAL_MERCHANT;
    expect(isZibalConfigured()).toBe(false);

    process.env.ZIBAL_SANDBOX = "true";
    expect(isZibalConfigured()).toBe(true);
    process.env.PAYMENT_PROVIDER = "zibal";
    expect(canAcceptPayments()).toBe(true);
    expect(getProviderByName("zibal").name).toBe("zibal");

    process.env.ZIBAL_SANDBOX = "false";
    expect(isZibalConfigured()).toBe(false);
    expect(canAcceptPayments()).toBe(false);

    process.env.ZIBAL_MERCHANT = "real-merchant-key";
    expect(isZibalConfigured()).toBe(true);
    expect(canAcceptPayments()).toBe(true);
  });
});

describe("ZibalProvider request & verify", () => {
  const originalEnv = { ...process.env };
  const fetchMock = vi.fn();

  beforeEach(() => {
    process.env.ZIBAL_SANDBOX = "true";
    delete process.env.ZIBAL_MERCHANT;
    process.env.NEXTAUTH_URL = "https://byte.test";
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
    resetProviderCache();
  });

  it("creates a payment in sandbox mode using merchant 'zibal' and returns start URL + trackId", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ trackId: 391827465, result: 100, message: "success" }),
    });

    const provider = new ZibalProvider();
    const res = await provider.createPayment(
      250_000,
      "IRT",
      "https://byte.test/api/payments/callback?ref=BYTE-Z-1",
      { description: "خرید از فروشگاه بایت" },
    );

    expect(res).toEqual({
      redirectUrl: "https://gateway.zibal.ir/start/391827465",
      paymentRef: "391827465",
    });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://gateway.zibal.ir/v1/request");
    expect(JSON.parse(String(init.body))).toEqual({
      merchant: "zibal",
      amount: 2_500_000,
      callbackUrl: "https://byte.test/api/payments/callback?ref=BYTE-Z-1",
      orderId: "BYTE-Z-1",
      description: "خرید از فروشگاه بایت",
    });
  });

  it("uses ZIBAL_MERCHANT in production mode and rejects rejected requests", async () => {
    process.env.ZIBAL_SANDBOX = "false";
    process.env.ZIBAL_MERCHANT = "merchant-prod-abc";
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ result: 102, message: "merchant not found" }),
    });

    const provider = new ZibalProvider();
    await expect(
      provider.createPayment(100_000, "IRT", "https://byte.test/api/payments/callback?ref=BYTE-Z-2"),
    ).rejects.toThrow("zibal_request_rejected");

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({
      merchant: "merchant-prod-abc",
      description: "عضویت بایت‌کلاب",
    });
  });

  it("verifies result 100 and 201 only when returned amount matches expected Rial amount", async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ result: 100, amount: 2_500_000, refNumber: 987654321, status: 1 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ result: 201, amount: 2_500_000, refNumber: 987654321, status: 1 }),
      });

    const provider = new ZibalProvider();
    const first = await provider.verifyPayment("391827465", 250_000, "IRT");
    expect(first).toMatchObject({ paid: true, providerRef: "987654321", raw: { outcome: "paid", result: 100 } });

    const second = await provider.verifyPayment("391827465", 250_000, "IRT");
    expect(second).toMatchObject({ paid: true, providerRef: "987654321", raw: { outcome: "paid", result: 201 } });
  });

  it("fails closed when Zibal returns result 100 with a mismatched amount", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ result: 100, amount: 1_000_000, refNumber: 111222, status: 1 }),
    });

    const provider = new ZibalProvider();
    const verified = await provider.verifyPayment("391827465", 250_000, "IRT");
    expect(verified.paid).toBe(false);
    expect(verified.raw).toMatchObject({
      outcome: "failed",
      reason: "amount_mismatch",
      returnedAmount: 1_000_000,
      expectedAmount: 2_500_000,
    });
  });

  it("rejects non-numeric trackId inputs without calling Zibal", async () => {
    const provider = new ZibalProvider();
    const verified = await provider.verifyPayment("not-a-track-id", 100_000, "IRT");
    expect(verified).toEqual({
      paid: false,
      providerRef: null,
      raw: { outcome: "failed", reason: "invalid_verify_input" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
