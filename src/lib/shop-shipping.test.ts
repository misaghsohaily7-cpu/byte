import { describe, expect, it } from "vitest";
import {
  computePartnerCommission,
  normalizeDigits,
  quoteShopShipping,
  shopShippingSchema,
} from "./shop-shipping";

describe("shop-shipping", () => {
  it("normalizes Persian and Arabic numerals to ASCII digits", () => {
    expect(normalizeDigits("۰۹۱۲۳۴۵۶۷۸۹")).toBe("09123456789");
    expect(normalizeDigits("١٢٣٤٥٦٧٨٩٠")).toBe("1234567890");
  });

  it("quotes Pishtaz flat fee below threshold, free above threshold, and Tipax as COD 0", () => {
    const pishtazPaid = quoteShopShipping("pishtaz", BigInt(850_000));
    expect(pishtazPaid).toEqual({
      method: "pishtaz",
      paymentMode: "prepaid",
      shippingAmountToman: BigInt(75_000),
      totalAmountToman: BigInt(925_000),
      freeShippingApplied: false,
    });

    const pishtazFree = quoteShopShipping("pishtaz", BigInt(2_000_000));
    expect(pishtazFree).toEqual({
      method: "pishtaz",
      paymentMode: "prepaid",
      shippingAmountToman: BigInt(0),
      totalAmountToman: BigInt(2_000_000),
      freeShippingApplied: true,
    });

    const tipax = quoteShopShipping("tipax", BigInt(850_000));
    expect(tipax).toEqual({
      method: "tipax",
      paymentMode: "cod",
      shippingAmountToman: BigInt(0),
      totalAmountToman: BigInt(850_000),
      freeShippingApplied: false,
    });
  });

  it("validates Iranian mobile/postal codes with Persian digits and supports international addresses", () => {
    const irValid = shopShippingSchema.safeParse({
      shippingMethod: "pishtaz",
      countryCode: "ir",
      recipientName: "علی رضایی",
      recipientPhone: "۰۹۱۲-۳۴۵-۶۷۸۹",
      province: "تهران",
      city: "تهران",
      addressLine: "خیابان ولیعصر، کوچه بهار، پلاک ۱۲",
      postalCode: "۱۲۳۴۵-۶۷۸۹۰",
    });
    expect(irValid.success).toBe(true);
    if (irValid.success) {
      expect(irValid.data.countryCode).toBe("IR");
      expect(irValid.data.recipientPhone).toBe("09123456789");
      expect(irValid.data.postalCode).toBe("1234567890");
    }

    const irBadPhone = shopShippingSchema.safeParse({
      shippingMethod: "tipax",
      recipientName: "علی رضایی",
      recipientPhone: "02188881111",
      province: "تهران",
      city: "تهران",
      addressLine: "خیابان ولیعصر، پلاک ۱۲",
      postalCode: "1234567890",
    });
    expect(irBadPhone.success).toBe(false);

    const irBadPostal = shopShippingSchema.safeParse({
      shippingMethod: "tipax",
      recipientName: "علی رضایی",
      recipientPhone: "09123456789",
      province: "تهران",
      city: "تهران",
      addressLine: "خیابان ولیعصر، پلاک ۱۲",
      postalCode: "12345",
    });
    expect(irBadPostal.success).toBe(false);

    const intlValid = shopShippingSchema.safeParse({
      shippingMethod: "pishtaz",
      countryCode: "DE",
      recipientName: "Sara Ahmadi",
      recipientPhone: "+4915123456789",
      province: "Berlin",
      city: "Berlin",
      addressLine: "Friedrichstrasse 100, Apt 4",
      postalCode: "10117",
    });
    expect(intlValid.success).toBe(true);
  });

  it("computes integer BigInt partner commission and payout split accurately", () => {
    expect(computePartnerCommission(BigInt(1_000_000), 15)).toEqual({
      commissionAmountToman: BigInt(150_000),
      payoutAmountToman: BigInt(850_000),
    });
    expect(computePartnerCommission(BigInt(333_333), 12.5)).toEqual({
      commissionAmountToman: BigInt(41_667),
      payoutAmountToman: BigInt(291_666),
    });
  });
});
