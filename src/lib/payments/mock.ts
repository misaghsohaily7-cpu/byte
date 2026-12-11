/**
 * BYTE CLUB — MOCK PROVIDER (R5b Phase 2).
 *
 * Simulates a full PSP (payment service provider) so the ENTIRE order
 * flow can be tested end-to-end without money:
 *
 *   POST /api/payments              (merchant: creates the row, pending)
 *     → redirectUrl = /payments/mock/checkout?ref=…&amount=…
 *       (the fake gateway screen — retro-styled, shows the amount,
 *        «پرداخت موفق» / «لغو» buttons)
 *   click → POST /api/payments/mock/settle  (the gateway's pay action)
 *     → settlePayment() records the outcome (this file, in-process map)
 *     → verifyPayment() + row settled ATOMICALLY in the same request
 *     → 303 back through /api/payments/callback (pass-through; the row
 *       is already terminal — mirrors how PSPs notify the merchant
 *       server-side before the browser lands on the return URL)
 *     → /payments/result?ref=…   (the receipt)
 *
 * Simulation boundaries (documented honestly):
 * - The "gateway" keeps state in a MODULE-LEVEL MAP keyed by the
 *   merchant orderRef (its paymentRef === orderRef — this file's choice
 *   of handle). Because settle+verify+row-update happen in ONE request,
 *   there is NO restart window: a settled row stays settled even if the
 *   process dies right after; a never-settled row just stays "pending"
 *   (like an abandoned real checkout).
 * - verifyPayment() is idempotent and repeatable: re-calling after a
 *   settle returns the same result until process restart, after which
 *   an already-terminal row is never re-verified anyway.
 * - providerRef is generated per settle (ok/nok receipt) and is saved
 *   for BOTH outcomes per the provider contract.
 */
import { randomBytes } from "node:crypto";
import type {
  CreatePaymentOptions,
  CreatePaymentResult,
  PaymentProvider,
  VerifyPaymentResult,
} from "./provider";

export type MockOutcome = "paid" | "cancelled";

interface MockGatewayRecord {
  amount: number;
  currency: string;
  callbackUrl: string;
  description?: string;
  createdAt: number;
  /** null until the user clicks one of the checkout buttons */
  outcome: MockOutcome | null;
  /** generated per settle — the gateway's receipt id */
  providerRef: string | null;
}

/** The fake gateway's own ledger — lives ONLY in this process. */
const gatewayLedger = new Map<string, MockGatewayRecord>();

const receipt = (outcome: MockOutcome) =>
  `mockpay_${outcome === "paid" ? "ok" : "nok"}_${randomBytes(4).toString("hex")}`;

export class MockProvider implements PaymentProvider {
  readonly name = "mock";
  readonly label = "MOCK PAY GATEWAY (dev only — no money moves)";

  /**
   * Merchant call: register the attempt in the fake gateway and hand
   * back the internal checkout URL. callbackUrl MUST carry ?ref=<orderRef>
   * (BYTE's API always does); the mock keys its ledger by that orderRef.
   */
  async createPayment(
    amount: number,
    currency: string,
    callbackUrl: string,
    options?: CreatePaymentOptions,
  ): Promise<CreatePaymentResult> {
    const orderRef = new URL(callbackUrl, "http://byte.internal").searchParams.get(
      "ref",
    );
    if (!orderRef) {
      throw new Error(
        "MockProvider.createPayment: callbackUrl must contain ?ref=<orderRef>",
      );
    }
    gatewayLedger.set(orderRef, {
      amount,
      currency,
      callbackUrl,
      description: options?.description?.trim() || undefined,
      createdAt: Date.now(),
      outcome: null,
      providerRef: null,
    });
    const params = new URLSearchParams({ ref: orderRef, amount: String(amount), currency });
    return {
      redirectUrl: `/payments/mock/checkout?${params.toString()}`,
      paymentRef: orderRef,
    };
  }

  /** The fake gateway's PAY ACTION — called by the settle endpoint only. */
  settlePayment(orderRef: string, outcome: MockOutcome): void {
    const rec = gatewayLedger.get(orderRef);
    if (!rec) {
      throw new Error("unknown_mock_ref");
    }
    if (rec.outcome === null) {
      rec.outcome = outcome;
      rec.providerRef = receipt(outcome);
    }
  }

  /** Merchant call: server-to-server confirmation (idempotent). */
  async verifyPayment(paymentRef: string, amount: number, currency: string): Promise<VerifyPaymentResult> {
    const rec = gatewayLedger.get(paymentRef);
    if (rec && (rec.amount !== amount || rec.currency !== currency)) {
      return { paid: false, providerRef: rec.providerRef, raw: { reason: "amount_mismatch" } };
    }
    if (!rec || rec.outcome === null) {
      return {
        paid: false,
        providerRef: rec?.providerRef ?? null,
        raw: { reason: rec ? "not_settled" : "unknown_ref" },
      };
    }
    return {
      paid: rec.outcome === "paid",
      providerRef: rec.providerRef,
      raw: { outcome: rec.outcome, gateway: "mock" },
    };
  }
}
