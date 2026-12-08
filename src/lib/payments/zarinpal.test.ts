import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toZarinPalGatewayAmount, ZarinPalProvider } from "./zarinpal";

describe("ZarinPal amount conversion", () => {
  it("converts Toman to Rial once at the provider boundary", () => {
    expect(toZarinPalGatewayAmount(149_000, "IRT")).toBe(1_490_000);
    expect(toZarinPalGatewayAmount(3_990_000, "IRT")).toBe(39_900_000);
  });

  it("leaves amounts already stored in Rial unchanged", () => {
    expect(toZarinPalGatewayAmount(1_490_000, "IRR")).toBe(1_490_000);
  });

  it("rejects unsafe, nonpositive or unknown-currency amounts", () => {
    expect(() => toZarinPalGatewayAmount(0, "IRT")).toThrow("invalid_payment_amount");
    expect(() => toZarinPalGatewayAmount(Number.MAX_SAFE_INTEGER, "IRT")).toThrow("invalid_payment_amount");
    expect(() => toZarinPalGatewayAmount(1000, "USD")).toThrow("unsupported_payment_currency");
  });
});

describe("ZarinPalProvider.createPayment description", () => {
  const originalEnv = { ...process.env };
  const fetchMock = vi.fn();

  beforeEach(() => {
    process.env.ZARINPAL_MERCHANT_ID = "merchant-test-uuid";
    process.env.ZARINPAL_SANDBOX = "true";
    process.env.NEXTAUTH_URL = "https://byte.test";
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: { code: 100, authority: "A00000000000000000000000000000000001" } }),
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
  });

  it("defaults to club membership description for backward compatibility", async () => {
    const provider = new ZarinPalProvider();
    await provider.createPayment(149_000, "IRT", "https://byte.test/api/payments/callback?ref=BYTE-1");

    const init = fetchMock.mock.calls[0]?.[1] as { body: string };
    expect(JSON.parse(init.body)).toMatchObject({
      amount: 1_490_000,
      description: "عضویت بایت‌کلاب",
    });
  });

  it("sends custom shop description when provided and falls back on blank description", async () => {
    const provider = new ZarinPalProvider();
    await provider.createPayment(
      925_000,
      "IRT",
      "https://byte.test/api/payments/callback?ref=BYTE-SHOP-1",
      { description: "خرید از فروشگاه بایت" },
    );

    const shopInit = fetchMock.mock.calls[0]?.[1] as { body: string };
    expect(JSON.parse(shopInit.body)).toMatchObject({
      amount: 9_250_000,
      description: "خرید از فروشگاه بایت",
    });

    await provider.createPayment(
      149_000,
      "IRT",
      "https://byte.test/api/payments/callback?ref=BYTE-2",
      { description: "   " },
    );
    const fallbackInit = fetchMock.mock.calls[1]?.[1] as { body: string };
    expect(JSON.parse(fallbackInit.body)).toMatchObject({
      description: "عضویت بایت‌کلاب",
    });
  });
});
