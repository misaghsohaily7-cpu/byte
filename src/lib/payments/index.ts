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

export type { CreatePaymentResult, PaymentProvider, VerifyPaymentResult } from "./provider";
export { MockProvider, type MockOutcome } from "./mock";

/** Registry — every supported gateway, keyed by its PAYMENT_PROVIDER value. */
const PROVIDERS: Record<string, () => PaymentProvider> = {
  mock: () => new MockProvider(),
  // zarinpal: () => new ZarinpalProvider(),   ← template for the future
};

let cached: PaymentProvider | null = null;

/**
 * The active provider — PAYMENT_PROVIDER env (default "mock").
 * Cached per process; throws a helpful PERSIAN error on unknown values
 * so a misconfigured deploy fails loudly at first use, not silently.
 */
export function getProvider(): PaymentProvider {
  if (cached) return cached;
  const key = (process.env.PAYMENT_PROVIDER ?? "mock").trim().toLowerCase() || "mock";
  const factory = PROVIDERS[key];
  if (!factory) {
    throw new Error(
      `درگاه پرداخت پیکربندی‌شده شناخته شده نیست: PAYMENT_PROVIDER="${key}". ` +
        `مقادیر مجاز: ${Object.keys(PROVIDERS).join(" | ")}. ` +
        `برای افزودن درگاه جدید، یک فایل در src/lib/payments/ بسازید و همین‌جا ثبتش کنید.`,
    );
  }
  cached = factory();
  return cached;
}

/** Test/dev helper — resets the per-process cache. */
export function resetProviderCache(): void {
  cached = null;
}
