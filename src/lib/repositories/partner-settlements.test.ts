import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  partnerFindMany: vi.fn(),
  partnerFindUnique: vi.fn(),
  fulfillmentFindMany: vi.fn(),
  settingFindUnique: vi.fn(),
  settingUpsert: vi.fn(),
  auditCreate: vi.fn(),
}));

vi.mock("@/lib/db", () => {
  const tx = {
    partner: {
      findMany: mocks.partnerFindMany,
      findUnique: mocks.partnerFindUnique,
    },
    shopPartnerFulfillment: {
      findMany: mocks.fulfillmentFindMany,
    },
    setting: {
      findUnique: mocks.settingFindUnique,
      upsert: mocks.settingUpsert,
    },
    adminAuditEvent: {
      create: mocks.auditCreate,
    },
  };
  return {
    db: {
      ...tx,
      $transaction: async <T>(fn: (client: typeof tx) => Promise<T>) => fn(tx),
    },
  };
});

import {
  getPartnerSettlementOverview,
  PARTNER_SETTLEMENTS_SETTING_KEY,
  PartnerSettlementError,
  recordPartnerSettlement,
} from "./partner-settlements";

describe("partner-settlements repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("computes BigInt unsettled and settled totals accurately per partner", async () => {
    mocks.partnerFindMany.mockResolvedValueOnce([
      {
        id: "p-1",
        businessName: "آسیاب طلایی",
        slug: "golden-mill",
        iban: "IR120170000000123456789012",
      },
    ]);
    mocks.fulfillmentFindMany.mockResolvedValueOnce([
      {
        id: "f-settled",
        partnerId: "p-1",
        subtotalAmountToman: BigInt("1000000"),
        commissionAmountToman: BigInt("150000"),
        payoutAmountToman: BigInt("850000"),
      },
      {
        id: "f-open-1",
        partnerId: "p-1",
        subtotalAmountToman: BigInt("9007199254740993"),
        commissionAmountToman: BigInt("100000"),
        payoutAmountToman: BigInt("9007199254640993"),
      },
      {
        id: "f-open-2",
        partnerId: "p-1",
        subtotalAmountToman: BigInt("200000"),
        commissionAmountToman: BigInt("30000"),
        payoutAmountToman: BigInt("170000"),
      },
    ]);
    mocks.settingFindUnique.mockResolvedValueOnce({
      value: JSON.stringify([
        {
          id: "batch-1",
          partnerId: "p-1",
          fulfillmentIds: ["f-settled"],
          totalGross: "1000000",
          totalCommission: "150000",
          totalNet: "850000",
          iban: "IR120170000000123456789012",
          referenceCode: "PAYA-001",
          note: null,
          settledAt: "2026-12-01T10:00:00.000Z",
          settledBy: "admin-1",
        },
      ]),
    });

    const overview = await getPartnerSettlementOverview();

    expect(overview.partners).toHaveLength(1);
    const partner = overview.partners[0];
    expect(partner.partnerId).toBe("p-1");
    expect(partner.iban).toBe("IR120170000000123456789012");
    expect(partner.settledCount).toBe(1);
    expect(partner.settledNetToman).toBe("850000");
    expect(partner.unsettledCount).toBe(2);
    expect(partner.unsettledGrossToman).toBe("9007199254940993");
    expect(partner.unsettledCommissionToman).toBe("130000");
    expect(partner.unsettledNetToman).toBe("9007199254810993");
    expect(partner.unsettledFulfillmentIds).toEqual(["f-open-1", "f-open-2"]);
    expect(partner.history).toHaveLength(1);
  });

  it("records a settlement batch with BigInt sums, persists to Setting, and writes an audit log", async () => {
    mocks.partnerFindUnique.mockResolvedValueOnce({
      id: "p-1",
      businessName: "آسیاب طلایی",
      iban: "IR990170000000999999999999",
    });
    mocks.settingFindUnique.mockResolvedValueOnce(null);
    mocks.fulfillmentFindMany.mockResolvedValueOnce([
      {
        id: "f-1",
        partnerId: "p-1",
        status: "DELIVERED",
        subtotalAmountToman: BigInt("500000"),
        commissionAmountToman: BigInt("75000"),
        payoutAmountToman: BigInt("425000"),
        order: { paymentStatus: "PAID" },
      },
      {
        id: "f-2",
        partnerId: "p-1",
        status: "SHIPPED",
        subtotalAmountToman: BigInt("300000"),
        commissionAmountToman: BigInt("45000"),
        payoutAmountToman: BigInt("255000"),
        order: { paymentStatus: "PAID" },
      },
    ]);
    mocks.settingUpsert.mockResolvedValueOnce({});
    mocks.auditCreate.mockResolvedValueOnce({});

    const batch = await recordPartnerSettlement({
      partnerId: "p-1",
      fulfillmentIds: ["f-1", "f-2", "f-1"],
      referenceCode: "SATNA-778899",
      note: "تسویه آذر",
      adminUserId: "admin-1",
    });

    expect(batch.partnerId).toBe("p-1");
    expect(batch.fulfillmentIds).toEqual(["f-1", "f-2"]);
    expect(batch.totalGross).toBe("800000");
    expect(batch.totalCommission).toBe("120000");
    expect(batch.totalNet).toBe("680000");
    expect(batch.iban).toBe("IR990170000000999999999999");
    expect(batch.referenceCode).toBe("SATNA-778899");
    expect(batch.settledBy).toBe("admin-1");

    expect(mocks.settingUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { key: PARTNER_SETTLEMENTS_SETTING_KEY },
      }),
    );
    expect(mocks.auditCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: "admin-1",
        action: "partner_settlement_recorded",
        entityType: "partner_settlement",
        entityId: batch.id,
      }),
    });
  });

  it("prevents double-payout when any fulfillment was already settled", async () => {
    mocks.partnerFindUnique.mockResolvedValueOnce({
      id: "p-1",
      businessName: "آسیاب طلایی",
      iban: null,
    });
    mocks.settingFindUnique.mockResolvedValueOnce({
      value: JSON.stringify([
        {
          id: "batch-existing",
          partnerId: "p-1",
          fulfillmentIds: ["f-1"],
          totalGross: "500000",
          totalCommission: "75000",
          totalNet: "425000",
          iban: null,
          referenceCode: "PAYA-OLD",
          note: null,
          settledAt: "2026-12-01T10:00:00.000Z",
          settledBy: "admin-1",
        },
      ]),
    });

    await expect(
      recordPartnerSettlement({
        partnerId: "p-1",
        fulfillmentIds: ["f-1", "f-2"],
        referenceCode: "PAYA-DUP",
        adminUserId: "admin-1",
      }),
    ).rejects.toThrowError(PartnerSettlementError);

    expect(mocks.settingUpsert).not.toHaveBeenCalled();
    expect(mocks.auditCreate).not.toHaveBeenCalled();
  });

  it("rejects fulfillments belonging to another partner or unpaid orders", async () => {
    mocks.partnerFindUnique.mockResolvedValueOnce({
      id: "p-1",
      businessName: "آسیاب طلایی",
      iban: null,
    });
    mocks.settingFindUnique.mockResolvedValueOnce(null);
    mocks.fulfillmentFindMany.mockResolvedValueOnce([
      {
        id: "f-foreign",
        partnerId: "p-OTHER",
        status: "DELIVERED",
        subtotalAmountToman: BigInt("100000"),
        commissionAmountToman: BigInt("15000"),
        payoutAmountToman: BigInt("85000"),
        order: { paymentStatus: "PAID" },
      },
    ]);

    await expect(
      recordPartnerSettlement({
        partnerId: "p-1",
        fulfillmentIds: ["f-foreign"],
        referenceCode: "PAYA-999",
        adminUserId: "admin-1",
      }),
    ).rejects.toMatchObject({ code: "invalid_fulfillments" });

    mocks.partnerFindUnique.mockResolvedValueOnce({
      id: "p-1",
      businessName: "آسیاب طلایی",
      iban: null,
    });
    mocks.settingFindUnique.mockResolvedValueOnce(null);
    mocks.fulfillmentFindMany.mockResolvedValueOnce([
      {
        id: "f-unpaid",
        partnerId: "p-1",
        status: "PAID",
        subtotalAmountToman: BigInt("100000"),
        commissionAmountToman: BigInt("15000"),
        payoutAmountToman: BigInt("85000"),
        order: { paymentStatus: "PENDING" },
      },
    ]);

    await expect(
      recordPartnerSettlement({
        partnerId: "p-1",
        fulfillmentIds: ["f-unpaid"],
        referenceCode: "PAYA-998",
        adminUserId: "admin-1",
      }),
    ).rejects.toMatchObject({ code: "invalid_fulfillments" });
  });
});
