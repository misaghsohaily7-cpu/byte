import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  transaction: vi.fn(),
  fulfillmentFindFirst: vi.fn(),
  fulfillmentUpdate: vi.fn(),
  fulfillmentFindMany: vi.fn(),
  shopOrderFindMany: vi.fn(),
  shopOrderUpdate: vi.fn(),
  notifyOrderShippedSms: vi.fn(),
}));

vi.mock("@/lib/sms/transactional", () => ({
  notifyOrderShippedSms: h.notifyOrderShippedSms,
}));

vi.mock("@/lib/db", () => ({
  db: {
    shopPartnerFulfillment: {
      findFirst: h.fulfillmentFindFirst,
      update: h.fulfillmentUpdate,
      findMany: h.fulfillmentFindMany,
    },
    shopOrder: {
      findMany: h.shopOrderFindMany,
      update: h.shopOrderUpdate,
    },
    $transaction: h.transaction,
  },
}));

import {
  canTransitionFulfillmentStatus,
  getPartnerSalesSummary,
  listAdminShopOrders,
  PartnerFulfillmentError,
  updateAdminFirstPartyFulfillment,
  updatePartnerFulfillment,
} from "./shop-fulfillments";

function makeFulfillmentRecord(status: "PAID" | "PREPARING" | "SHIPPED" | "DELIVERED", trackingCode: string | null = null) {
  return {
    id: "ful-1",
    orderId: "order-1",
    status,
    carrier: "pishtaz",
    trackingCode,
    commissionRate: 15,
    subtotalAmountToman: BigInt(1_000_000),
    commissionAmountToman: BigInt(150_000),
    payoutAmountToman: BigInt(850_000),
    shippedAt: status === "SHIPPED" || status === "DELIVERED" ? new Date("2026-12-04T12:00:00.000Z") : null,
    deliveredAt: status === "DELIVERED" ? new Date("2026-12-04T14:00:00.000Z") : null,
    createdAt: new Date("2026-12-04T10:00:00.000Z"),
    order: {
      orderRef: "BYTE-P-1",
      status: "CONFIRMED",
      paymentStatus: "PAID",
      shippingMethod: "pishtaz",
      shippingPaymentMode: "prepaid",
      recipientName: "علی رضایی",
      recipientPhone: "09123456789",
      province: "تهران",
      city: "تهران",
      addressLine: "خیابان ولیعصر",
      postalCode: "1234567890",
      deliveryNote: null,
    },
    items: [
      {
        id: "item-1",
        productSlug: "scale",
        productNameFa: "ترازو",
        productNameEn: "Scale",
        variantNameFa: null,
        variantNameEn: null,
        quantity: 1,
        unitPriceAmountToman: BigInt(1_000_000),
        lineTotalAmountToman: BigInt(1_000_000),
      },
    ],
  };
}

describe("shop-fulfillments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.transaction.mockImplementation(async (callback) =>
      callback({
        shopPartnerFulfillment: {
          findFirst: h.fulfillmentFindFirst,
          update: h.fulfillmentUpdate,
          findMany: h.fulfillmentFindMany,
        },
        shopOrder: {
          update: h.shopOrderUpdate,
        },
      }),
    );
  });

  it("enforces valid fulfillment transitions only", () => {
    expect(canTransitionFulfillmentStatus("PAID", "PREPARING")).toBe(true);
    expect(canTransitionFulfillmentStatus("PAID", "SHIPPED")).toBe(true);
    expect(canTransitionFulfillmentStatus("PREPARING", "SHIPPED")).toBe(true);
    expect(canTransitionFulfillmentStatus("SHIPPED", "DELIVERED")).toBe(true);
    expect(canTransitionFulfillmentStatus("PENDING_PAYMENT", "SHIPPED")).toBe(false);
    expect(canTransitionFulfillmentStatus("DELIVERED", "PAID")).toBe(false);
    expect(canTransitionFulfillmentStatus("CANCELLED", "PREPARING")).toBe(false);
  });

  it("requires a tracking code when marking shipped and syncs parent ShopOrder status", async () => {
    h.fulfillmentFindFirst.mockResolvedValueOnce(makeFulfillmentRecord("PAID"));
    await expect(
      updatePartnerFulfillment("partner-1", "ful-1", { status: "SHIPPED", trackingCode: "12" }),
    ).rejects.toMatchObject({ code: "tracking_required" });

    h.fulfillmentFindFirst.mockResolvedValueOnce(makeFulfillmentRecord("PAID"));
    h.fulfillmentUpdate.mockResolvedValueOnce(makeFulfillmentRecord("SHIPPED", "POST-99887766"));
    h.fulfillmentFindMany.mockResolvedValueOnce([{ status: "SHIPPED" }, { status: "PAID" }]);

    const updated = await updatePartnerFulfillment("partner-1", "ful-1", {
      status: "SHIPPED",
      trackingCode: "POST-99887766",
    });
    expect(updated.status).toBe("SHIPPED");
    expect(updated.trackingCode).toBe("POST-99887766");
    expect(h.shopOrderUpdate).toHaveBeenCalledWith({
      where: { id: "order-1" },
      data: { status: "SHIPPED" },
    });
    expect(h.notifyOrderShippedSms).toHaveBeenCalledWith({
      recipientPhone: "09123456789",
      orderRef: "BYTE-P-1",
      carrier: "pishtaz",
      trackingCode: "POST-99887766",
    });

    h.notifyOrderShippedSms.mockClear();
    h.fulfillmentFindFirst.mockResolvedValueOnce(makeFulfillmentRecord("SHIPPED", "POST-99887766"));
    h.fulfillmentUpdate.mockResolvedValueOnce(makeFulfillmentRecord("DELIVERED", "POST-99887766"));
    h.fulfillmentFindMany.mockResolvedValueOnce([{ status: "DELIVERED" }]);

    await updatePartnerFulfillment("partner-1", "ful-1", { status: "DELIVERED" });
    expect(h.shopOrderUpdate).toHaveBeenLastCalledWith({
      where: { id: "order-1" },
      data: { status: "DELIVERED" },
    });
    expect(h.notifyOrderShippedSms).not.toHaveBeenCalled();
  });

  it("updates admin first-party fulfillments, dispatches shipped SMS, and flags opsReview orders", async () => {
    h.fulfillmentFindFirst.mockResolvedValueOnce(makeFulfillmentRecord("PREPARING"));
    h.fulfillmentUpdate.mockResolvedValueOnce({
      ...makeFulfillmentRecord("SHIPPED", "TIPAX-776655"),
      carrier: "tipax",
    });
    h.fulfillmentFindMany.mockResolvedValueOnce([{ status: "SHIPPED" }]);

    const shipped = await updateAdminFirstPartyFulfillment("ful-1", {
      status: "SHIPPED",
      carrier: "tipax",
      trackingCode: "TIPAX-776655",
    });

    expect(h.fulfillmentFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "ful-1", partnerId: null },
      }),
    );
    expect(shipped.status).toBe("SHIPPED");
    expect(shipped.trackingCode).toBe("TIPAX-776655");
    expect(h.notifyOrderShippedSms).toHaveBeenCalledWith({
      recipientPhone: "09123456789",
      orderRef: "BYTE-P-1",
      carrier: "tipax",
      trackingCode: "TIPAX-776655",
    });

    h.shopOrderFindMany.mockResolvedValueOnce([
      {
        id: "ord-ops-1",
        orderRef: "BYTE-OPS-1",
        status: "AWAITING_PAYMENT",
        paymentStatus: "PAID",
        subtotalAmountToman: BigInt(500_000),
        shippingAmountToman: BigInt(50_000),
        totalAmountToman: BigInt(550_000),
        shippingMethod: "pishtaz",
        shippingPaymentMode: "prepaid",
        recipientName: "مریم",
        recipientPhone: "09120000001",
        province: "تهران",
        city: "تهران",
        addressLine: "ونک",
        postalCode: "1111111111",
        deliveryNote: "[OPS_REVIEW:late_settlement_stock_insufficient]",
        createdAt: new Date("2026-12-08T08:00:00.000Z"),
        updatedAt: new Date("2026-12-08T08:05:00.000Z"),
        user: { email: "buyer@byte.test", name: "Maryam" },
        payments: [{ reconciliationError: "late_settlement_stock_insufficient" }],
        items: [],
        fulfillments: [
          {
            id: "ful-fp-1",
            orderId: "ord-ops-1",
            partnerId: null,
            partnerBusinessName: null,
            status: "PAID",
            carrier: null,
            trackingCode: null,
            commissionRate: 0,
            subtotalAmountToman: BigInt(500_000),
            commissionAmountToman: BigInt(0),
            payoutAmountToman: BigInt(500_000),
            shippedAt: null,
            deliveredAt: null,
            createdAt: new Date("2026-12-08T08:00:00.000Z"),
            items: [],
          },
        ],
      },
    ]);

    const orders = await listAdminShopOrders({ filter: "ops_review" });
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({
      orderRef: "BYTE-OPS-1",
      opsReview: true,
      reconciliationErrors: ["late_settlement_stock_insufficient"],
      hasFirstPartyFulfillment: true,
    });
  });

  it("throws not_found when partner does not own fulfillment", async () => {
    h.fulfillmentFindFirst.mockResolvedValueOnce(null);
    await expect(
      updatePartnerFulfillment("partner-2", "ful-1", { status: "PREPARING" }),
    ).rejects.toBeInstanceOf(PartnerFulfillmentError);
  });

  it("aggregates partner sales summary with BigInt precision", async () => {
    h.fulfillmentFindMany.mockResolvedValueOnce([
      {
        status: "PAID",
        subtotalAmountToman: BigInt(500_000),
        commissionAmountToman: BigInt(75_000),
        payoutAmountToman: BigInt(425_000),
      },
      {
        status: "DELIVERED",
        subtotalAmountToman: BigInt(1_500_000),
        commissionAmountToman: BigInt(225_000),
        payoutAmountToman: BigInt(1_275_000),
      },
    ]);

    const summary = await getPartnerSalesSummary("partner-1");
    expect(summary).toEqual({
      totalOrders: 2,
      pendingFulfillmentCount: 1,
      shippedCount: 0,
      deliveredCount: 1,
      grossSalesToman: "2000000",
      commissionToman: "300000",
      netPayoutToman: "1700000",
    });
  });
});
