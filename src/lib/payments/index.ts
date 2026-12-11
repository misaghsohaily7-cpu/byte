/**
 * BYTE CLUB — PROVIDER REGISTRY (R5b Phase 2).
 *
 * ═══════════════════════════════════════════════════════════════════
 *  ADDING A GATEWAY = ONE NEW FILE + ONE ENV VALUE. NO OTHER CHANGES.
 *  (the architecture-review rule — do not violate it)
 * ═══════════════════════════════════════════════════════════════════
 *
 *   1. Create src/lib/payments/zarinpal.ts implementing PaymentProvider
 *      (full contract JSDoc in ./provider.ts — createPayment +
 *      idempotent verifyPayment, providerRef saved for both outcomes).
 *   2. Register it in PROVIDERS below.
 *   3. Set PAYMENT_PROVIDER=zarinpal in .env (boot-hook seeds the key).
 *
 * Nothing else moves: API routes, repository, pages, and the Payment
 * table are provider-agnostic (per-row `provider` column records which
 * socket processed each attempt).
 */
import type { PaymentProvider } from "./provider";
import { MockProvider } from "./mock";
import { isZarinPalConfigured, ZarinPalProvider } from "./zarinpal";
import { isZibalConfigured, ZibalProvider } from "./zibal";

export type {
  CreatePaymentOptions,
  CreatePaymentResult,
  PaymentProvider,
  VerifyPaymentResult,
} from "./provider";
export { MockProvider, type MockOutcome } from "./mock";
export { ZarinPalProvider, isZarinPalConfigured } from "./zarinpal";
export { ZibalProvider, isZibalConfigured } from "./zibal";

/** Registry — every supported gateway, keyed by its PAYMENT_PROVIDER value. */
const PROVIDERS: Record<string, () => PaymentProvider> = {
  mock: () => new MockProvider(),
  zarinpal: () => new ZarinPalProvider(),
  zibal: () => new ZibalProvider(),
};

const cached = new Map<string, PaymentProvider>();

function assertProviderAllowedInEnv(normalized: string): void {
  if (process.env.NODE_ENV === "production" && normalized === "mock") {
    throw new Error(
      'درگاه پرداخت آزمایشی (mock) در محیط تولید مجاز نیست. متغیر PAYMENT_PROVIDER را به یک درگاه واقعی (مانند "zarinpal") تنظیم کنید.',
    );
  }
}

/**
 * The active provider — PAYMENT_PROVIDER env (default "mock").
 * Cached per process; fails closed for mock in production and throws a
 * helpful PERSIAN error on unknown values so a misconfigured deploy fails
 * loudly at first use, not silently.
 */
export function getProvider(): PaymentProvider {
  const key = (process.env.PAYMENT_PROVIDER ?? "mock").trim().toLowerCase() || "mock";
  assertProviderAllowedInEnv(key);
  return getProviderByName(key);
}

/** Resolve the provider recorded on a payment, even if deployment config changed since checkout. */
export function getProviderByName(key: string): PaymentProvider {
  const normalized = key.trim().toLowerCase();
  assertProviderAllowedInEnv(normalized);
  const existing = cached.get(normalized);
  if (existing) return existing;
  const factory = PROVIDERS[normalized];
  if (!factory) {
    throw new Error(
      `درگاه پرداخت پیکربندی‌شده شناخته شده نیست: PAYMENT_PROVIDER="${normalized}". ` +
        `مقادیر مجاز: ${Object.keys(PROVIDERS).join(" | ")}. ` +
        `برای افزودن درگاه جدید، یک فایل در src/lib/payments/ بسازید و همین‌جا ثبتش کنید.`,
    );
  }
  const provider = factory();
  cached.set(normalized, provider);
  return provider;
}

/** The mock gateway is intentionally unavailable for live production sales. */
export function canAcceptPayments(): boolean {
  const key = (process.env.PAYMENT_PROVIDER ?? "mock").trim().toLowerCase() || "mock";
  if (key === "zarinpal") return isZarinPalConfigured();
  if (key === "zibal") return isZibalConfigured();
  return key === "mock" && process.env.NODE_ENV !== "production";
}

/** Test/dev helper — resets the per-process cache. */
export function resetProviderCache(): void {
  cached.clear();
}
