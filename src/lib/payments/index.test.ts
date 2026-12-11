import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  canAcceptPayments,
  getProvider,
  getProviderByName,
  MockProvider,
  resetProviderCache,
  ZarinPalProvider,
} from "./index";

describe("payment provider registry fail-closed production guards", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetProviderCache();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    resetProviderCache();
  });

  function setNodeEnv(value: string) {
    (process.env as Record<string, string | undefined>).NODE_ENV = value;
  }

  it("allows MockProvider in non-production when PAYMENT_PROVIDER is unset or mock", () => {
    setNodeEnv("test");
    delete process.env.PAYMENT_PROVIDER;
    expect(canAcceptPayments()).toBe(true);
    expect(getProvider()).toBeInstanceOf(MockProvider);

    process.env.PAYMENT_PROVIDER = "mock";
    expect(canAcceptPayments()).toBe(true);
    expect(getProvider()).toBeInstanceOf(MockProvider);
  });

  it("fails closed in production when PAYMENT_PROVIDER is unset, blank, or mock", () => {
    setNodeEnv("production");
    delete process.env.PAYMENT_PROVIDER;
    expect(canAcceptPayments()).toBe(false);
    expect(() => getProvider()).toThrow(/mock/i);

    process.env.PAYMENT_PROVIDER = "   ";
    expect(canAcceptPayments()).toBe(false);
    expect(() => getProvider()).toThrow(/mock/i);

    process.env.PAYMENT_PROVIDER = "mock";
    expect(canAcceptPayments()).toBe(false);
    expect(() => getProvider()).toThrow(/mock/i);
  });

  it("rejects getProviderByName('mock') in production even if mock was cached earlier", () => {
    setNodeEnv("test");
    delete process.env.PAYMENT_PROVIDER;
    expect(getProviderByName("mock")).toBeInstanceOf(MockProvider);

    setNodeEnv("production");
    expect(() => getProviderByName("mock")).toThrow(/mock/i);
  });

  it("allows zarinpal in production and checks ZARINPAL_MERCHANT_ID in canAcceptPayments", () => {
    setNodeEnv("production");
    process.env.PAYMENT_PROVIDER = "zarinpal";
    delete process.env.ZARINPAL_MERCHANT_ID;
    expect(canAcceptPayments()).toBe(false);
    expect(getProvider()).toBeInstanceOf(ZarinPalProvider);

    process.env.ZARINPAL_MERCHANT_ID = "merchant-uuid-1234";
    expect(canAcceptPayments()).toBe(true);
  });
});
