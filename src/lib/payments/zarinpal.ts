import type {
  CreatePaymentOptions,
  CreatePaymentResult,
  PaymentProvider,
  VerifyPaymentResult,
} from "./provider";

const DEFAULT_ZARINPAL_DESCRIPTION = "عضویت بایت‌کلاب";

type ApiEnvelope = {
  data?: { code?: number; authority?: string; ref_id?: number | string; message?: string };
  errors?: unknown;
};

/** BYTE stores Iranian prices in Toman (IRT); ZarinPal's payment API uses Rial. */
export function toZarinPalGatewayAmount(amount: number, currency: string): number {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error("invalid_payment_amount");
  if (currency !== "IRT" && currency !== "IRR") throw new Error("unsupported_payment_currency");
  const gatewayAmount = currency === "IRT" ? amount * 10 : amount;
  if (!Number.isSafeInteger(gatewayAmount)) throw new Error("invalid_payment_amount");
  return gatewayAmount;
}

/** ZarinPal's official v4 web-gateway adapter. Amount/currency come only from our DB plan. */
export class ZarinPalProvider implements PaymentProvider {
  readonly name = "zarinpal";
  readonly label = "ZarinPal";

  private readonly merchantId = process.env.ZARINPAL_MERCHANT_ID?.trim() ?? "";
  private readonly sandbox = process.env.ZARINPAL_SANDBOX === "true";
  private readonly apiBase = this.sandbox
    ? "https://sandbox.zarinpal.com/pg/v4"
    : "https://payment.zarinpal.com/pg/v4";

  private requireMerchant() {
    if (!this.merchantId) throw new Error("zarinpal_not_configured");
  }

  private async post(path: string, body: Record<string, unknown>): Promise<ApiEnvelope> {
    const response = await fetch(`${this.apiBase}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    const json = (await response.json().catch(() => null)) as ApiEnvelope | null;
    if (!response.ok || !json) throw new Error(`zarinpal_http_${response.status}`);
    return json;
  }

  async createPayment(
    amount: number,
    currency: string,
    callbackUrl: string,
    options?: CreatePaymentOptions,
  ): Promise<CreatePaymentResult> {
    this.requireMerchant();
    const gatewayAmount = toZarinPalGatewayAmount(amount, currency);
    const callback = new URL(callbackUrl, process.env.NEXTAUTH_URL);
    const description = options?.description?.trim() || DEFAULT_ZARINPAL_DESCRIPTION;
    const result = await this.post("/payment/request.json", {
      merchant_id: this.merchantId,
      amount: gatewayAmount,
      description,
      callback_url: callback.toString(),
    });
    const authority = result.data?.authority;
    if (result.data?.code !== 100 || !authority) throw new Error("zarinpal_request_rejected");
    const host = this.sandbox ? "https://sandbox.zarinpal.com" : "https://www.zarinpal.com";
    return {
      redirectUrl: `${host}/pg/StartPay/${encodeURIComponent(authority)}`,
      paymentRef: authority,
    };
  }

  async verifyPayment(authority: string, amount: number, currency: string): Promise<VerifyPaymentResult> {
    this.requireMerchant();
    if (!authority) {
      return { paid: false, providerRef: null, raw: { outcome: "failed", reason: "invalid_verify_input" } };
    }
    let gatewayAmount: number;
    try {
      gatewayAmount = toZarinPalGatewayAmount(amount, currency);
    } catch (error) {
      return { paid: false, providerRef: null, raw: { outcome: "failed", reason: error instanceof Error ? error.message : "invalid_verify_input" } };
    }
    const result = await this.post("/payment/verify.json", {
      merchant_id: this.merchantId,
      amount: gatewayAmount,
      authority,
    });
    const code = result.data?.code;
    const paid = code === 100 || code === 101;
    return {
      paid,
      providerRef: result.data?.ref_id == null ? null : String(result.data.ref_id),
      raw: { outcome: paid ? "paid" : "failed", code: code ?? null },
    };
  }
}

export function isZarinPalConfigured(): boolean {
  return Boolean(process.env.ZARINPAL_MERCHANT_ID?.trim());
}
