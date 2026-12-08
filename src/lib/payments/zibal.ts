import type {
  CreatePaymentOptions,
  CreatePaymentResult,
  PaymentProvider,
  VerifyPaymentResult,
} from "./provider";

const DEFAULT_ZIBAL_DESCRIPTION = "عضویت بایت‌کلاب";
const ZIBAL_API_BASE = "https://gateway.zibal.ir/v1";
const ZIBAL_START_BASE = "https://gateway.zibal.ir/start";
const ZIBAL_TIMEOUT_MS = 10_000;

type ZibalRequestEnvelope = {
  trackId?: number | string;
  result?: number;
  message?: string;
};

type ZibalVerifyEnvelope = {
  paidAt?: string;
  amount?: number;
  result?: number;
  status?: number;
  refNumber?: number | string | null;
  description?: string;
  cardNumber?: string;
  orderId?: string;
  message?: string;
};

/** BYTE stores Iranian prices in Toman (IRT); Zibal's payment API uses Rial. */
export function toZibalGatewayAmount(amount: number, currency: string): number {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error("invalid_payment_amount");
  if (currency !== "IRT" && currency !== "IRR") throw new Error("unsupported_payment_currency");
  const gatewayAmount = currency === "IRT" ? amount * 10 : amount;
  if (!Number.isSafeInteger(gatewayAmount)) throw new Error("invalid_payment_amount");
  return gatewayAmount;
}

/** True when sandbox mode ("zibal" merchant) or a real ZIBAL_MERCHANT key is configured. */
export function isZibalConfigured(): boolean {
  if (process.env.ZIBAL_SANDBOX === "true") return true;
  return Boolean(process.env.ZIBAL_MERCHANT?.trim());
}

/** Zibal v1 Iranian web-gateway adapter. Amount/currency come strictly from our DB rows. */
export class ZibalProvider implements PaymentProvider {
  readonly name = "zibal";
  readonly label = "Zibal";

  private resolveMerchant(): string {
    if (process.env.ZIBAL_SANDBOX === "true") return "zibal";
    const merchant = process.env.ZIBAL_MERCHANT?.trim() ?? "";
    if (!merchant) throw new Error("zibal_not_configured");
    return merchant;
  }

  private async post<T>(path: string, body: Record<string, unknown>): Promise<T> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), ZIBAL_TIMEOUT_MS);
    try {
      const response = await fetch(`${ZIBAL_API_BASE}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
        signal: controller.signal,
      });
      const json = (await response.json().catch(() => null)) as T | null;
      if (!response.ok || !json) throw new Error(`zibal_http_${response.status}`);
      return json;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async createPayment(
    amount: number,
    currency: string,
    callbackUrl: string,
    options?: CreatePaymentOptions,
  ): Promise<CreatePaymentResult> {
    const merchant = this.resolveMerchant();
    const gatewayAmount = toZibalGatewayAmount(amount, currency);
    const callback = new URL(callbackUrl, process.env.NEXTAUTH_URL);
    const orderId = callback.searchParams.get("ref")?.trim() || undefined;
    const description = options?.description?.trim() || DEFAULT_ZIBAL_DESCRIPTION;

    const result = await this.post<ZibalRequestEnvelope>("/request", {
      merchant,
      amount: gatewayAmount,
      callbackUrl: callback.toString(),
      ...(orderId ? { orderId } : {}),
      description,
    });

    const trackId = result.trackId;
    if (result.result !== 100 || trackId == null || String(trackId).trim() === "") {
      throw new Error("zibal_request_rejected");
    }

    const trackIdStr = String(trackId).trim();
    return {
      redirectUrl: `${ZIBAL_START_BASE}/${encodeURIComponent(trackIdStr)}`,
      paymentRef: trackIdStr,
    };
  }

  async verifyPayment(paymentRef: string, amount: number, currency: string): Promise<VerifyPaymentResult> {
    const merchant = this.resolveMerchant();
    const trimmedRef = paymentRef.trim();
    if (!trimmedRef || !/^\d+$/.test(trimmedRef)) {
      return {
        paid: false,
        providerRef: null,
        raw: { outcome: "failed", reason: "invalid_verify_input" },
      };
    }

    let expectedAmount: number;
    try {
      expectedAmount = toZibalGatewayAmount(amount, currency);
    } catch (error) {
      return {
        paid: false,
        providerRef: null,
        raw: { outcome: "failed", reason: error instanceof Error ? error.message : "invalid_verify_input" },
      };
    }

    const trackId = Number(trimmedRef);
    if (!Number.isSafeInteger(trackId) || trackId <= 0) {
      return {
        paid: false,
        providerRef: null,
        raw: { outcome: "failed", reason: "invalid_verify_input" },
      };
    }

    const result = await this.post<ZibalVerifyEnvelope>("/verify", {
      merchant,
      trackId,
    });

    const code = result.result;
    const statusOk = code === 100 || code === 201;
    const returnedAmount = typeof result.amount === "number" ? result.amount : null;
    const amountMatches = returnedAmount === expectedAmount;
    const paid = statusOk && amountMatches;
    const providerRef =
      result.refNumber != null && String(result.refNumber).trim() !== ""
        ? String(result.refNumber)
        : paid
          ? trimmedRef
          : null;

    return {
      paid,
      providerRef,
      raw: {
        outcome: paid ? "paid" : "failed",
        result: code ?? null,
        status: result.status ?? null,
        ...(statusOk && !amountMatches
          ? { reason: "amount_mismatch", returnedAmount, expectedAmount }
          : {}),
      },
    };
  }
}
