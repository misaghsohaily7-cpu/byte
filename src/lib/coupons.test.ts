import { describe, expect, it } from "vitest";
import {
  applySafeDiscountsToman,
  computeCouponDiscountToman,
  couponWriteSchema,
  evaluateCouponEligibility,
  MIN_PAYABLE_TOMAN,
  normalizeCouponCode,
  type CouponRecord,
} from "./coupons";

const baseCoupon: CouponRecord = {
  code: "BYTE20",
  kind: "percent",
  value: 20,
  scope: "all",
  labelFa: "تخفیف ۲۰ درصدی",
  labelEn: "20% off",
  minSubtotalToman: null,
  maxDiscountToman: null,
  maxRedemptions: null,
  startsAt: null,
  endsAt: null,
  active: true,
  usedCount: 0,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("coupon normalization & schema validation", () => {
  it("normalizes codes to trimmed uppercase ASCII including Persian digits", () => {
    expect(normalizeCouponCode("  byte۲۰  ")).toBe("BYTE20");
    expect(normalizeCouponCode("club_new-1")).toBe("CLUB_NEW-1");
  });

  it("validates percent bounds (1..90%) and fixed Toman bounds (>= 1000)", () => {
    expect(couponWriteSchema.safeParse({ code: "ok10", kind: "percent", value: 10 }).success).toBe(true);
    expect(couponWriteSchema.safeParse({ code: "bad0", kind: "percent", value: 0 }).success).toBe(false);
    expect(couponWriteSchema.safeParse({ code: "bad95", kind: "percent", value: 95 }).success).toBe(false);
    expect(couponWriteSchema.safeParse({ code: "fix50k", kind: "fixed_toman", value: 50_000 }).success).toBe(true);
    expect(couponWriteSchema.safeParse({ code: "fix500", kind: "fixed_toman", value: 500 }).success).toBe(false);
    expect(
      couponWriteSchema.safeParse({
        code: "badwindow",
        kind: "percent",
        value: 10,
        startsAt: "2026-12-10T00:00:00.000Z",
        endsAt: "2026-12-01T00:00:00.000Z",
      }).success,
    ).toBe(false);
  });
});

describe("computeCouponDiscountToman", () => {
  it("computes exact BigInt percentage discounts and honors maxDiscountToman caps", () => {
    expect(computeCouponDiscountToman(BigInt(1_000_000), { kind: "percent", value: 15, maxDiscountToman: null })).toBe(
      BigInt(150_000),
    );
    expect(
      computeCouponDiscountToman(BigInt(1_000_000), { kind: "percent", value: 25, maxDiscountToman: 100_000 }),
    ).toBe(BigInt(100_000));
  });

  it("computes fixed Toman discounts capped at subtotal", () => {
    expect(computeCouponDiscountToman(BigInt(500_000), { kind: "fixed_toman", value: 75_000, maxDiscountToman: null })).toBe(
      BigInt(75_000),
    );
    expect(computeCouponDiscountToman(BigInt(50_000), { kind: "fixed_toman", value: 100_000, maxDiscountToman: null })).toBe(
      BigInt(50_000),
    );
  });
});

describe("evaluateCouponEligibility & applySafeDiscountsToman", () => {
  it("enforces active flag, scope, schedule window, redemption cap, and minimum subtotal", () => {
    const now = Date.parse("2026-06-15T12:00:00.000Z");

    expect(
      evaluateCouponEligibility({ ...baseCoupon, active: false }, { scope: "shop", subtotalToman: BigInt(500_000), nowMs: now }),
    ).toMatchObject({ valid: false, reason: "inactive" });

    expect(
      evaluateCouponEligibility({ ...baseCoupon, scope: "club" }, { scope: "shop", subtotalToman: BigInt(500_000), nowMs: now }),
    ).toMatchObject({ valid: false, reason: "wrong_scope" });

    expect(
      evaluateCouponEligibility(
        { ...baseCoupon, startsAt: "2026-07-01T00:00:00.000Z" },
        { scope: "shop", subtotalToman: BigInt(500_000), nowMs: now },
      ),
    ).toMatchObject({ valid: false, reason: "not_started" });

    expect(
      evaluateCouponEligibility(
        { ...baseCoupon, endsAt: "2026-06-01T00:00:00.000Z" },
        { scope: "shop", subtotalToman: BigInt(500_000), nowMs: now },
      ),
    ).toMatchObject({ valid: false, reason: "expired" });

    expect(
      evaluateCouponEligibility(
        { ...baseCoupon, maxRedemptions: 5 },
        { scope: "shop", subtotalToman: BigInt(500_000), usedCount: 5, nowMs: now },
      ),
    ).toMatchObject({ valid: false, reason: "redemption_limit_reached" });

    expect(
      evaluateCouponEligibility(
        { ...baseCoupon, minSubtotalToman: 600_000 },
        { scope: "shop", subtotalToman: BigInt(500_000), nowMs: now },
      ),
    ).toMatchObject({ valid: false, reason: "min_subtotal_not_met" });

    expect(
      evaluateCouponEligibility(baseCoupon, { scope: "shop", subtotalToman: BigInt(500_000), nowMs: now }),
    ).toMatchObject({ valid: true, discountToman: BigInt(100_000) });
  });

  it("combines Club + coupon discounts safely without dropping payable subtotal below 1,000 Toman", () => {
    const res = applySafeDiscountsToman(BigInt(100_000), BigInt(10_000), BigInt(95_000));
    expect(res.appliedClubDiscountToman).toBe(BigInt(10_000));
    expect(res.appliedCouponDiscountToman).toBe(BigInt(89_000));
    expect(res.discountedSubtotalToman).toBe(MIN_PAYABLE_TOMAN);
  });
});
