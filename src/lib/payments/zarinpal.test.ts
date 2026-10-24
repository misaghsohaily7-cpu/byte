import { describe, expect, it } from "vitest";
import { toZarinPalGatewayAmount } from "./zarinpal";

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
