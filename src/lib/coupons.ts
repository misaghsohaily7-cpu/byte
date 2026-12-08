import { z } from "zod";
import { normalizeDigits } from "@/lib/shop-shipping";

/** Minimum gateway-payable amount in Toman (10,000 Rials). */
export const MIN_PAYABLE_TOMAN = BigInt(1000);

export const couponKinds = ["percent", "fixed_toman"] as const;
export type CouponKind = (typeof couponKinds)[number];

export const couponScopes = ["all", "club", "shop"] as const;
export type CouponScope = (typeof couponScopes)[number];

export type CouponCheckoutScope = "club" | "shop";

export type CouponInvalidReason =
  | "invalid_code"
  | "not_found"
  | "inactive"
  | "wrong_scope"
  | "not_started"
  | "expired"
  | "redemption_limit_reached"
  | "min_subtotal_not_met"
  | "no_discount";

/** Normalize user or admin coupon input to canonical UPPERCASE ASCII. */
export function normalizeCouponCode(raw: string): string {
  return normalizeDigits(raw).trim().toUpperCase();
}

export const couponCodeSchema = z
  .string()
  .trim()
  .transform(normalizeCouponCode)
  .pipe(z.string().regex(/^[A-Z0-9_-]{3,32}$/, "invalid_coupon_code"));

const optionalIsoDateSchema = z
  .union([z.string().trim(), z.null(), z.undefined()])
  .transform((val) => {
    if (!val) return null;
    const ms = Date.parse(val);
    if (!Number.isFinite(ms)) return "__invalid__";
    return new Date(ms).toISOString();
  })
  .refine((val) => val !== "__invalid__", { message: "invalid_datetime" });

const optionalNullableInt = (min: number, max: number) =>
  z.preprocess(
    (val) => (val === "" || val === undefined || val === null ? null : val),
    z.coerce.number().int().min(min).max(max).nullable(),
  );

export const couponWriteSchema = z
  .object({
    code: couponCodeSchema,
    kind: z.enum(couponKinds),
    value: z.coerce.number().int().min(1).max(500_000_000),
    scope: z.enum(couponScopes).default("all"),
    labelFa: z.string().trim().max(120).optional().default(""),
    labelEn: z.string().trim().max(120).optional().default(""),
    minSubtotalToman: optionalNullableInt(0, 500_000_000).default(null),
    maxDiscountToman: optionalNullableInt(1000, 500_000_000).default(null),
    maxRedemptions: optionalNullableInt(1, 1_000_000).default(null),
    startsAt: optionalIsoDateSchema.default(null),
    endsAt: optionalIsoDateSchema.default(null),
    active: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.kind === "percent" && (data.value < 1 || data.value > 90)) {
      ctx.addIssue({
        code: "custom",
        path: ["value"],
        message: "percent_out_of_range",
      });
    }
    if (data.kind === "fixed_toman" && data.value < 1000) {
      ctx.addIssue({
        code: "custom",
        path: ["value"],
        message: "fixed_discount_too_small",
      });
    }
    if (data.startsAt && data.endsAt && Date.parse(data.startsAt) >= Date.parse(data.endsAt)) {
      ctx.addIssue({
        code: "custom",
        path: ["endsAt"],
        message: "ends_before_starts",
      });
    }
  });

export type CouponWriteInput = z.infer<typeof couponWriteSchema>;

export interface CouponRecord {
  code: string;
  kind: CouponKind;
  value: number;
  scope: CouponScope;
  labelFa: string;
  labelEn: string;
  minSubtotalToman: number | null;
  maxDiscountToman: number | null;
  maxRedemptions: number | null;
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  usedCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CouponEvaluationResult {
  valid: boolean;
  discountToman: bigint;
  labelFa: string;
  labelEn: string;
  reason?: CouponInvalidReason;
}

/**
 * Compute exact integer Toman discount using BigInt math.
 * Percent coupons are bounded to 1..90% and optionally capped by maxDiscountToman.
 * Fixed coupons are bounded by subtotalToman.
 */
export function computeCouponDiscountToman(
  subtotalToman: bigint,
  coupon: Pick<CouponRecord, "kind" | "value" | "maxDiscountToman">,
): bigint {
  if (subtotalToman <= BigInt(0)) return BigInt(0);

  if (coupon.kind === "percent") {
    const pct = Number.isInteger(coupon.value) ? coupon.value : Math.floor(coupon.value);
    if (pct < 1 || pct > 90) return BigInt(0);
    let discount = (subtotalToman * BigInt(pct)) / BigInt(100);
    if (coupon.maxDiscountToman != null && coupon.maxDiscountToman > 0) {
      const cap = BigInt(Math.floor(coupon.maxDiscountToman));
      if (discount > cap) discount = cap;
    }
    return discount > subtotalToman ? subtotalToman : discount;
  }

  if (coupon.kind === "fixed_toman") {
    const fixed = Number.isFinite(coupon.value) && coupon.value > 0 ? BigInt(Math.floor(coupon.value)) : BigInt(0);
    if (fixed <= BigInt(0)) return BigInt(0);
    return fixed > subtotalToman ? subtotalToman : fixed;
  }

  return BigInt(0);
}

/** Pure eligibility + discount evaluation for a single coupon record. */
export function evaluateCouponEligibility(
  coupon: CouponRecord,
  input: {
    scope: CouponCheckoutScope;
    subtotalToman: bigint;
    usedCount?: number;
    nowMs?: number;
  },
): CouponEvaluationResult {
  const nowMs = input.nowMs ?? Date.now();
  const usedCount = input.usedCount ?? coupon.usedCount ?? 0;
  const labelFa =
    coupon.labelFa.trim() ||
    (coupon.kind === "percent" ? `تخفیف ${coupon.value}٪` : `تخفیف ${coupon.value.toLocaleString("fa-IR")} تومان`);
  const labelEn =
    coupon.labelEn.trim() ||
    (coupon.kind === "percent" ? `${coupon.value}% off` : `${coupon.value.toLocaleString("en-US")} Toman off`);

  const fail = (reason: CouponInvalidReason): CouponEvaluationResult => ({
    valid: false,
    discountToman: BigInt(0),
    labelFa,
    labelEn,
    reason,
  });

  if (!coupon.active) return fail("inactive");
  if (coupon.scope !== "all" && coupon.scope !== input.scope) return fail("wrong_scope");

  if (coupon.startsAt) {
    const startsMs = Date.parse(coupon.startsAt);
    if (Number.isFinite(startsMs) && nowMs < startsMs) return fail("not_started");
  }
  if (coupon.endsAt) {
    const endsMs = Date.parse(coupon.endsAt);
    if (Number.isFinite(endsMs) && nowMs > endsMs) return fail("expired");
  }
  if (coupon.maxRedemptions != null && usedCount >= coupon.maxRedemptions) {
    return fail("redemption_limit_reached");
  }
  if (coupon.minSubtotalToman != null && input.subtotalToman < BigInt(coupon.minSubtotalToman)) {
    return fail("min_subtotal_not_met");
  }

  const discountToman = computeCouponDiscountToman(input.subtotalToman, coupon);
  if (discountToman <= BigInt(0)) return fail("no_discount");

  return {
    valid: true,
    discountToman,
    labelFa,
    labelEn,
  };
}

/**
 * Safely combine a Club member discount and a coupon discount so the resulting
 * merchandise subtotal stays >= MIN_PAYABLE_TOMAN (1,000 Toman) whenever the
 * original subtotal was >= 1,000 Toman, and never becomes negative.
 */
export function applySafeDiscountsToman(
  subtotalToman: bigint,
  clubDiscountToman: bigint,
  couponDiscountToman: bigint,
): {
  appliedClubDiscountToman: bigint;
  appliedCouponDiscountToman: bigint;
  totalDiscountToman: bigint;
  discountedSubtotalToman: bigint;
} {
  if (subtotalToman <= BigInt(0)) {
    return {
      appliedClubDiscountToman: BigInt(0),
      appliedCouponDiscountToman: BigInt(0),
      totalDiscountToman: BigInt(0),
      discountedSubtotalToman: BigInt(0),
    };
  }

  const maxTotalDiscount =
    subtotalToman > MIN_PAYABLE_TOMAN ? subtotalToman - MIN_PAYABLE_TOMAN : BigInt(0);

  const safeClub = clubDiscountToman > BigInt(0) ? clubDiscountToman : BigInt(0);
  const appliedClubDiscountToman = safeClub > maxTotalDiscount ? maxTotalDiscount : safeClub;

  const remainingRoom = maxTotalDiscount - appliedClubDiscountToman;
  const safeCoupon = couponDiscountToman > BigInt(0) ? couponDiscountToman : BigInt(0);
  const appliedCouponDiscountToman = safeCoupon > remainingRoom ? remainingRoom : safeCoupon;

  const totalDiscountToman = appliedClubDiscountToman + appliedCouponDiscountToman;
  const discountedSubtotalToman = subtotalToman - totalDiscountToman;

  return {
    appliedClubDiscountToman,
    appliedCouponDiscountToman,
    totalDiscountToman,
    discountedSubtotalToman,
  };
}
