import { z } from "zod";

export const SHOP_SHIPPING_METHOD_CODES = ["pishtaz", "tipax"] as const;
export type ShopShippingMethodCode = (typeof SHOP_SHIPPING_METHOD_CODES)[number];
export type ShopShippingPaymentMode = "prepaid" | "cod";

export interface ShopShippingMethodDef {
  code: ShopShippingMethodCode;
  paymentMode: ShopShippingPaymentMode;
  defaultFeeToman: bigint;
  freeOverToman: bigint | null;
  nameFa: string;
  nameEn: string;
  etaFa: string;
  etaEn: string;
}

export const SHOP_SHIPPING_METHODS: Record<ShopShippingMethodCode, ShopShippingMethodDef> = {
  pishtaz: {
    code: "pishtaz",
    paymentMode: "prepaid",
    defaultFeeToman: BigInt(75_000),
    freeOverToman: BigInt(2_000_000),
    nameFa: "پست پیشتاز",
    nameEn: "Iran Post Pishtaz",
    etaFa: "۲ تا ۴ روز کاری",
    etaEn: "2–4 business days",
  },
  tipax: {
    code: "tipax",
    paymentMode: "cod",
    defaultFeeToman: BigInt(0),
    freeOverToman: null,
    nameFa: "تیپاکس (پس‌کرایه)",
    nameEn: "Tipax (Collect on delivery)",
    etaFa: "۱ تا ۳ روز کاری",
    etaEn: "1–3 business days",
  },
};

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** Convert Persian/Arabic-Indic numerals to ASCII digits. */
export function normalizeDigits(value: string): string {
  let out = "";
  for (const ch of value) {
    const faIdx = PERSIAN_DIGITS.indexOf(ch);
    if (faIdx !== -1) {
      out += String(faIdx);
      continue;
    }
    const arIdx = ARABIC_DIGITS.indexOf(ch);
    if (arIdx !== -1) {
      out += String(arIdx);
      continue;
    }
    out += ch;
  }
  return out;
}

export const shopShippingSchema = z
  .object({
    shippingMethod: z.enum(SHOP_SHIPPING_METHOD_CODES),
    countryCode: z
      .string()
      .trim()
      .transform((value) => value.toUpperCase())
      .pipe(z.string().regex(/^[A-Z]{2}$/))
      .default("IR"),
    recipientName: z.string().trim().min(2).max(120),
    recipientPhone: z
      .string()
      .trim()
      .transform((value) => normalizeDigits(value).replace(/[\s()-]/g, "")),
    province: z.string().trim().min(2).max(80),
    city: z.string().trim().min(2).max(80),
    addressLine: z.string().trim().min(8).max(400),
    postalCode: z
      .string()
      .trim()
      .transform((value) => normalizeDigits(value).replace(/[\s-]/g, "")),
    deliveryNote: z.string().trim().max(300).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const isIran = data.countryCode === "IR";
    if (isIran) {
      if (!/^09\d{9}$/.test(data.recipientPhone)) {
        ctx.addIssue({
          code: "custom",
          path: ["recipientPhone"],
          message: "invalid_ir_phone",
        });
      }
      if (!/^\d{10}$/.test(data.postalCode)) {
        ctx.addIssue({
          code: "custom",
          path: ["postalCode"],
          message: "invalid_ir_postal_code",
        });
      }
    } else {
      if (!/^\+?\d{7,18}$/.test(data.recipientPhone)) {
        ctx.addIssue({
          code: "custom",
          path: ["recipientPhone"],
          message: "invalid_phone",
        });
      }
      if (!/^[A-Za-z0-9]{3,16}$/.test(data.postalCode)) {
        ctx.addIssue({
          code: "custom",
          path: ["postalCode"],
          message: "invalid_postal_code",
        });
      }
    }
  });

export type ShopShippingInput = z.infer<typeof shopShippingSchema>;

export interface ShopShippingQuote {
  method: ShopShippingMethodCode;
  paymentMode: ShopShippingPaymentMode;
  shippingAmountToman: bigint;
  totalAmountToman: bigint;
  freeShippingApplied: boolean;
}

/** Calculate authoritative shipping fee and payable total in whole Toman. */
export function quoteShopShipping(
  method: ShopShippingMethodCode,
  subtotalAmountToman: bigint,
  overrides?: { pishtazFeeToman?: bigint; freeOverToman?: bigint },
): ShopShippingQuote {
  const def = SHOP_SHIPPING_METHODS[method];
  if (def.paymentMode === "cod") {
    return {
      method,
      paymentMode: def.paymentMode,
      shippingAmountToman: BigInt(0),
      totalAmountToman: subtotalAmountToman,
      freeShippingApplied: false,
    };
  }
  const fee = overrides?.pishtazFeeToman ?? def.defaultFeeToman;
  const freeOver = overrides?.freeOverToman ?? def.freeOverToman;
  const freeShippingApplied = freeOver !== null && freeOver > BigInt(0) && subtotalAmountToman >= freeOver;
  const shippingAmountToman = freeShippingApplied ? BigInt(0) : fee;
  return {
    method,
    paymentMode: def.paymentMode,
    shippingAmountToman,
    totalAmountToman: subtotalAmountToman + shippingAmountToman,
    freeShippingApplied,
  };
}

/** Integer BigInt partner commission split (rounded half-up to nearest Toman). */
export function computePartnerCommission(
  subtotalAmountToman: bigint,
  commissionRate: number,
): { commissionAmountToman: bigint; payoutAmountToman: bigint } {
  const clamped = Number.isFinite(commissionRate) ? Math.min(50, Math.max(0, commissionRate)) : 0;
  const basisPoints = BigInt(Math.round(clamped * 100));
  const commissionAmountToman = (subtotalAmountToman * basisPoints + BigInt(5000)) / BigInt(10000);
  const payoutAmountToman = subtotalAmountToman - commissionAmountToman;
  return { commissionAmountToman, payoutAmountToman };
}
