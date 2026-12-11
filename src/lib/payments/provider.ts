/**
 * BYTE CLUB — PAYMENT PROVIDER SOCKET (R5b Phase 2).
 *
 * THE ARCHITECTURE-REVIEW RULE: payment state in the BYTE database is
 * INDEPENDENT from any provider implementation. Everything a provider
 * does funnels through THIS interface; adding a new gateway is ONE new
 * file in src/lib/payments/ + one PAYMENT_PROVIDER env value — no other
 * code changes (see src/lib/payments/index.ts header).
 *
 * Contract for implementers (zarinpal, idpay, …):
 *
 *   1. createPayment(amount, currency, callbackUrl)
 *      → { redirectUrl, paymentRef }
 *      · redirectUrl: where the browser goes to pay. Absolute URL to
 *        YOUR gateway (or an internal path for the mock).
 *      · paymentRef: YOUR opaque handle for this attempt. You keep the
 *        mapping (module-level map like MockProvider, or a signed token).
 *        NOTE: the BYTE schema intentionally has no pending-authority
 *        column — if you need durable pending state, request a schema
 *        addendum from the owner. Do NOT invent your own tables.
 *      · callbackUrl: the BYTE browser-return endpoint
 *        (/api/payments/callback?ref=<orderRef>). You MAY append your
 *        own query params when the gateway sends the user back — the
 *        callback route forwards everything it gets to
 *        verifyPayment(<ref from query>) — keep your authority inside
 *        `ref` or self-verify in your own callback file.
 *
 *   2. verifyPayment(paymentRef, amount, currency) → { paid, providerRef, raw? }
 *      · Server-to-server confirmation with the gateway. Called by
 *        BYTE once per attempt when the browser returns. Return
 *        paid=false for cancellations/failures; providerRef is stored
 *        on the Payment row EITHER WAY (audit trail).
 *      · Idempotent: BYTE may call this more than once (retry, manual
 *        reconcile). Never double-charge; treat repeat calls as reads.
 *
 *   3. Row lifecycle (BYTE-owned, repository: src/lib/repositories/payments.ts):
 *      createPayment → row "pending" → verifyPayment → "paid" |
 *      "cancelled" (raw.outcome === "cancelled") | "failed".
 *      providerRef saved either way.
 *
 *   Security rules: never trust the browser return alone (the callback
 *   MUST re-verify server-side); never log full provider credentials;
 *   amounts travel as integers in the canonical plan currency. Currency-
 *   specific conversion happens inside each provider adapter; a provider must
 *   use the same converted amount for request and server verification.
 */

/** Optional metadata passed to createPayment (gateway display copy, etc.). */
export interface CreatePaymentOptions {
  /** Human-readable payment description shown on the gateway screen. */
  description?: string;
}

/** Result of createPayment — where to send the browser + your handle. */
export interface CreatePaymentResult {
  /** Browser redirect target (absolute URL, or internal path for mock). */
  redirectUrl: string;
  /** Provider's opaque attempt handle — passed back to verifyPayment. */
  paymentRef: string;
}

/** Result of verifyPayment — the ONLY source of truth for settling a row. */
export interface VerifyPaymentResult {
  /** true → row becomes "paid". false → "cancelled"/"failed". */
  paid: boolean;
  /**
   * Gateway's transaction/receipt id. Persisted on the Payment row for
   * BOTH outcomes (audit trail). Null when the gateway gave none.
   */
  providerRef: string | null;
  /** Provider-specific detail (raw payload subset / outcome labels). */
  raw?: Record<string, unknown>;
}

/** The socket every gateway plugs into. See file header for the contract. */
export interface PaymentProvider {
  /** Stable identifier — recorded per Payment row ("mock" | "zarinpal" | …). */
  readonly name: string;
  /** Human-readable label for admin surfaces (bilingual handled by UI). */
  readonly label: string;
  createPayment(
    amount: number,
    currency: string,
    callbackUrl: string,
    options?: CreatePaymentOptions,
  ): Promise<CreatePaymentResult>;
  verifyPayment(paymentRef: string, amount: number, currency: string): Promise<VerifyPaymentResult>;
}
