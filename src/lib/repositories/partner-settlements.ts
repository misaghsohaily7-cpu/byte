import { randomUUID } from "node:crypto";
import type { ShopFulfillmentStatus } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";

export const PARTNER_SETTLEMENTS_SETTING_KEY = "partner_settlements_v1";

const ELIGIBLE_FULFILLMENT_STATUSES: ShopFulfillmentStatus[] = [
  "PAID",
  "PREPARING",
  "SHIPPED",
  "DELIVERED",
];

const ELIGIBLE_STATUS_SET = new Set<string>(ELIGIBLE_FULFILLMENT_STATUSES);

export const partnerSettlementBatchSchema = z.object({
  id: z.string().min(1),
  partnerId: z.string().min(1),
  fulfillmentIds: z.array(z.string().min(1)).min(1),
  totalGross: z.string().regex(/^\d+$/),
  totalCommission: z.string().regex(/^\d+$/),
  totalNet: z.string().regex(/^\d+$/),
  iban: z.string().nullable(),
  referenceCode: z.string().min(1),
  note: z.string().nullable(),
  settledAt: z.string().min(1),
  settledBy: z.string().min(1),
});

export type PartnerSettlementBatch = z.infer<typeof partnerSettlementBatchSchema>;

export const recordPartnerSettlementInputSchema = z.object({
  partnerId: z.string().trim().min(1).max(120),
  fulfillmentIds: z.array(z.string().trim().min(1).max(120)).min(1).max(500),
  referenceCode: z.string().trim().min(2).max(120),
  note: z.string().trim().max(500).nullable().optional(),
});

export type PartnerSettlementSummary = {
  partnerId: string;
  businessName: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  iban: string | null;
  unsettledCount: number;
  unsettledGrossToman: string;
  unsettledCommissionToman: string;
  unsettledNetToman: string;
  settledCount: number;
  settledNetToman: string;
  unsettledFulfillmentIds: string[];
  history: PartnerSettlementBatch[];
};

export type PartnerSettlementOverview = {
  partners: PartnerSettlementSummary[];
  history: PartnerSettlementBatch[];
};

export type PartnerSettlementErrorCode =
  | "invalid_input"
  | "partner_not_found"
  | "already_settled"
  | "invalid_fulfillments";

export class PartnerSettlementError extends Error {
  constructor(readonly code: PartnerSettlementErrorCode, message?: string) {
    super(message ?? code);
    this.name = "PartnerSettlementError";
  }
}

export function parseStoredSettlementBatches(raw: string | null | undefined): PartnerSettlementBatch[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const batches: PartnerSettlementBatch[] = [];
    for (const item of parsed) {
      const checked = partnerSettlementBatchSchema.safeParse(item);
      if (checked.success) batches.push(checked.data);
    }
    return batches.sort((a, b) => b.settledAt.localeCompare(a.settledAt));
  } catch {
    return [];
  }
}

export async function listPartnerSettlementHistory(
  partnerId?: string,
): Promise<PartnerSettlementBatch[]> {
  const row = await db.setting.findUnique({
    where: { key: PARTNER_SETTLEMENTS_SETTING_KEY },
    select: { value: true },
  });
  const all = parseStoredSettlementBatches(row?.value);
  return partnerId ? all.filter((batch) => batch.partnerId === partnerId) : all;
}

export async function getPartnerSettlementOverview(
  partnerId?: string,
): Promise<PartnerSettlementOverview> {
  const [partners, fulfillments, historyRow] = await Promise.all([
    db.partner.findMany({
      where: partnerId ? { id: partnerId } : undefined,
      orderBy: [{ businessName: "asc" }, { id: "asc" }],
      select: {
        id: true,
        businessName: true,
        slug: true,
        iban: true,
      },
    }),
    db.shopPartnerFulfillment.findMany({
      where: {
        partnerId: partnerId ? partnerId : { not: null },
        status: { in: ELIGIBLE_FULFILLMENT_STATUSES },
        order: { paymentStatus: "PAID" },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        partnerId: true,
        subtotalAmountToman: true,
        commissionAmountToman: true,
        payoutAmountToman: true,
      },
    }),
    db.setting.findUnique({
      where: { key: PARTNER_SETTLEMENTS_SETTING_KEY },
      select: { value: true },
    }),
  ]);

  const allBatches = parseStoredSettlementBatches(historyRow?.value);
  const settledFulfillmentIds = new Set<string>();
  const batchesByPartner = new Map<string, PartnerSettlementBatch[]>();

  for (const batch of allBatches) {
    for (const fid of batch.fulfillmentIds) settledFulfillmentIds.add(fid);
    const list = batchesByPartner.get(batch.partnerId) ?? [];
    list.push(batch);
    batchesByPartner.set(batch.partnerId, list);
  }

  type Acc = {
    unsettledCount: number;
    unsettledGross: bigint;
    unsettledCommission: bigint;
    unsettledNet: bigint;
    settledCount: number;
    settledNet: bigint;
    unsettledFulfillmentIds: string[];
  };

  const accMap = new Map<string, Acc>();
  const ensureAcc = (pid: string): Acc => {
    let acc = accMap.get(pid);
    if (!acc) {
      acc = {
        unsettledCount: 0,
        unsettledGross: BigInt(0),
        unsettledCommission: BigInt(0),
        unsettledNet: BigInt(0),
        settledCount: 0,
        settledNet: BigInt(0),
        unsettledFulfillmentIds: [],
      };
      accMap.set(pid, acc);
    }
    return acc;
  };

  for (const row of fulfillments) {
    if (!row.partnerId) continue;
    const acc = ensureAcc(row.partnerId);
    if (settledFulfillmentIds.has(row.id)) {
      acc.settledCount += 1;
      acc.settledNet += row.payoutAmountToman;
    } else {
      acc.unsettledCount += 1;
      acc.unsettledGross += row.subtotalAmountToman;
      acc.unsettledCommission += row.commissionAmountToman;
      acc.unsettledNet += row.payoutAmountToman;
      acc.unsettledFulfillmentIds.push(row.id);
    }
  }

  const summaries: PartnerSettlementSummary[] = partners.map((partner) => {
    const acc = ensureAcc(partner.id);
    const partnerHistory = batchesByPartner.get(partner.id) ?? [];
    return {
      partnerId: partner.id,
      businessName: partner.businessName,
      slug: partner.slug,
      nameFa: partner.businessName,
      nameEn: partner.businessName,
      iban: partner.iban,
      unsettledCount: acc.unsettledCount,
      unsettledGrossToman: acc.unsettledGross.toString(),
      unsettledCommissionToman: acc.unsettledCommission.toString(),
      unsettledNetToman: acc.unsettledNet.toString(),
      settledCount: acc.settledCount,
      settledNetToman: acc.settledNet.toString(),
      unsettledFulfillmentIds: acc.unsettledFulfillmentIds,
      history: partnerHistory,
    };
  });

  const filteredHistory = partnerId
    ? allBatches.filter((b) => b.partnerId === partnerId)
    : allBatches;

  return {
    partners: summaries,
    history: filteredHistory,
  };
}

export async function recordPartnerSettlement(input: {
  partnerId: string;
  fulfillmentIds: string[];
  referenceCode: string;
  note?: string | null;
  adminUserId: string;
}): Promise<PartnerSettlementBatch> {
  const parsed = recordPartnerSettlementInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new PartnerSettlementError("invalid_input");
  }

  const partnerId = parsed.data.partnerId;
  const uniqueIds = Array.from(new Set(parsed.data.fulfillmentIds));
  if (uniqueIds.length === 0) {
    throw new PartnerSettlementError("invalid_input");
  }
  const referenceCode = parsed.data.referenceCode;
  const note = parsed.data.note?.trim() || null;

  return db.$transaction(async (tx) => {
    const partner = await tx.partner.findUnique({
      where: { id: partnerId },
      select: { id: true, businessName: true, iban: true },
    });
    if (!partner) {
      throw new PartnerSettlementError("partner_not_found");
    }

    const existingRow = await tx.setting.findUnique({
      where: { key: PARTNER_SETTLEMENTS_SETTING_KEY },
      select: { value: true },
    });
    const existingBatches = parseStoredSettlementBatches(existingRow?.value);
    const alreadySettled = new Set<string>();
    for (const batch of existingBatches) {
      for (const fid of batch.fulfillmentIds) alreadySettled.add(fid);
    }

    for (const fid of uniqueIds) {
      if (alreadySettled.has(fid)) {
        throw new PartnerSettlementError(
          "already_settled",
          `Fulfillment ${fid} is already settled`,
        );
      }
    }

    const rows = await tx.shopPartnerFulfillment.findMany({
      where: { id: { in: uniqueIds } },
      select: {
        id: true,
        partnerId: true,
        status: true,
        subtotalAmountToman: true,
        commissionAmountToman: true,
        payoutAmountToman: true,
        order: { select: { paymentStatus: true } },
      },
    });

    if (rows.length !== uniqueIds.length) {
      throw new PartnerSettlementError("invalid_fulfillments");
    }

    let totalGross = BigInt(0);
    let totalCommission = BigInt(0);
    let totalNet = BigInt(0);

    for (const row of rows) {
      if (
        row.partnerId !== partnerId ||
        row.order.paymentStatus !== "PAID" ||
        !ELIGIBLE_STATUS_SET.has(row.status)
      ) {
        throw new PartnerSettlementError("invalid_fulfillments");
      }
      totalGross += row.subtotalAmountToman;
      totalCommission += row.commissionAmountToman;
      totalNet += row.payoutAmountToman;
    }

    const batch: PartnerSettlementBatch = {
      id: randomUUID(),
      partnerId: partner.id,
      fulfillmentIds: uniqueIds,
      totalGross: totalGross.toString(),
      totalCommission: totalCommission.toString(),
      totalNet: totalNet.toString(),
      iban: partner.iban ?? null,
      referenceCode,
      note,
      settledAt: new Date().toISOString(),
      settledBy: input.adminUserId,
    };

    const nextBatches = [batch, ...existingBatches];
    await tx.setting.upsert({
      where: { key: PARTNER_SETTLEMENTS_SETTING_KEY },
      create: {
        key: PARTNER_SETTLEMENTS_SETTING_KEY,
        value: JSON.stringify(nextBatches),
      },
      update: {
        value: JSON.stringify(nextBatches),
      },
    });

    await tx.adminAuditEvent.create({
      data: {
        actorId: input.adminUserId,
        action: "partner_settlement_recorded",
        entityType: "partner_settlement",
        entityId: batch.id,
        afterJson: {
          partnerId: partner.id,
          partnerBusinessName: partner.businessName,
          fulfillmentCount: uniqueIds.length,
          totalGross: batch.totalGross,
          totalCommission: batch.totalCommission,
          totalNet: batch.totalNet,
          iban: batch.iban,
          referenceCode: batch.referenceCode,
        },
      },
    });

    return batch;
  });
}
