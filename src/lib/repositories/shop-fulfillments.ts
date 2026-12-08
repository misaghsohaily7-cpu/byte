import type { Prisma, ShopFulfillmentStatus, ShopOrderStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { notifyOrderShippedSms } from "@/lib/sms/transactional";

export const FULFILLMENT_TRANSITIONS: Record<ShopFulfillmentStatus, readonly ShopFulfillmentStatus[]> = {
  PENDING_PAYMENT: [],
  PAID: ["PREPARING", "SHIPPED"],
  PREPARING: ["SHIPPED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

export function canTransitionFulfillmentStatus(
  from: ShopFulfillmentStatus,
  to: ShopFulfillmentStatus,
): boolean {
  return FULFILLMENT_TRANSITIONS[from]?.includes(to) ?? false;
}

export class PartnerFulfillmentError extends Error {
  constructor(readonly code: "not_found" | "invalid_transition" | "tracking_required") {
    super(code);
    this.name = "PartnerFulfillmentError";
  }
}

export interface PartnerFulfillmentItemView {
  id: string;
  productSlug: string;
  productNameFa: string;
  productNameEn: string;
  variantNameFa: string | null;
  variantNameEn: string | null;
  quantity: number;
  unitPriceAmountToman: string;
  lineTotalAmountToman: string;
}

export interface PartnerFulfillmentView {
  id: string;
  orderId: string;
  orderRef: string;
  orderStatus: string;
  paymentStatus: string;
  status: ShopFulfillmentStatus;
  carrier: string | null;
  trackingCode: string | null;
  commissionRate: number;
  subtotalAmountToman: string;
  commissionAmountToman: string;
  payoutAmountToman: string;
  shippingMethod: string | null;
  shippingPaymentMode: string | null;
  recipientName: string | null;
  recipientPhone: string | null;
  province: string | null;
  city: string | null;
  addressLine: string | null;
  postalCode: string | null;
  deliveryNote: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  items: PartnerFulfillmentItemView[];
}

export interface PartnerSalesSummary {
  totalOrders: number;
  pendingFulfillmentCount: number;
  shippedCount: number;
  deliveredCount: number;
  grossSalesToman: string;
  commissionToman: string;
  netPayoutToman: string;
}

const VALID_LIST_STATUSES = new Set<ShopFulfillmentStatus>([
  "PAID",
  "PREPARING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
]);

function serializePartnerFulfillment(row: {
  id: string;
  orderId: string;
  status: ShopFulfillmentStatus;
  carrier: string | null;
  trackingCode: string | null;
  commissionRate: number;
  subtotalAmountToman: bigint;
  commissionAmountToman: bigint;
  payoutAmountToman: bigint;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  createdAt: Date;
  order: {
    orderRef: string;
    status: string;
    paymentStatus: string;
    shippingMethod: string | null;
    shippingPaymentMode: string | null;
    recipientName: string | null;
    recipientPhone: string | null;
    province: string | null;
    city: string | null;
    addressLine: string | null;
    postalCode: string | null;
    deliveryNote: string | null;
  };
  items: Array<{
    id: string;
    productSlug: string;
    productNameFa: string;
    productNameEn: string;
    variantNameFa: string | null;
    variantNameEn: string | null;
    quantity: number;
    unitPriceAmountToman: bigint;
    lineTotalAmountToman: bigint;
  }>;
}): PartnerFulfillmentView {
  return {
    id: row.id,
    orderId: row.orderId,
    orderRef: row.order.orderRef,
    orderStatus: row.order.status,
    paymentStatus: row.order.paymentStatus,
    status: row.status,
    carrier: row.carrier,
    trackingCode: row.trackingCode,
    commissionRate: row.commissionRate,
    subtotalAmountToman: row.subtotalAmountToman.toString(),
    commissionAmountToman: row.commissionAmountToman.toString(),
    payoutAmountToman: row.payoutAmountToman.toString(),
    shippingMethod: row.order.shippingMethod,
    shippingPaymentMode: row.order.shippingPaymentMode,
    recipientName: row.order.recipientName,
    recipientPhone: row.order.recipientPhone,
    province: row.order.province,
    city: row.order.city,
    addressLine: row.order.addressLine,
    postalCode: row.order.postalCode,
    deliveryNote: row.order.deliveryNote,
    shippedAt: row.shippedAt ? row.shippedAt.toISOString() : null,
    deliveredAt: row.deliveredAt ? row.deliveredAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    items: row.items.map((item) => ({
      id: item.id,
      productSlug: item.productSlug,
      productNameFa: item.productNameFa,
      productNameEn: item.productNameEn,
      variantNameFa: item.variantNameFa,
      variantNameEn: item.variantNameEn,
      quantity: item.quantity,
      unitPriceAmountToman: item.unitPriceAmountToman.toString(),
      lineTotalAmountToman: item.lineTotalAmountToman.toString(),
    })),
  };
}

const PARTNER_FULFILLMENT_INCLUDE = {
  order: {
    select: {
      orderRef: true,
      status: true,
      paymentStatus: true,
      shippingMethod: true,
      shippingPaymentMode: true,
      recipientName: true,
      recipientPhone: true,
      province: true,
      city: true,
      addressLine: true,
      postalCode: true,
      deliveryNote: true,
    },
  },
  items: {
    orderBy: { createdAt: "asc" as const },
    select: {
      id: true,
      productSlug: true,
      productNameFa: true,
      productNameEn: true,
      variantNameFa: true,
      variantNameEn: true,
      quantity: true,
      unitPriceAmountToman: true,
      lineTotalAmountToman: true,
    },
  },
};

export async function listPartnerFulfillments(
  partnerId: string,
  status?: string,
): Promise<PartnerFulfillmentView[]> {
  const exactStatus = status && VALID_LIST_STATUSES.has(status as ShopFulfillmentStatus)
    ? (status as ShopFulfillmentStatus)
    : undefined;

  const rows = await db.shopPartnerFulfillment.findMany({
    where: {
      partnerId,
      status: exactStatus ?? { not: "PENDING_PAYMENT" },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: PARTNER_FULFILLMENT_INCLUDE,
  });

  return rows.map(serializePartnerFulfillment);
}

export async function getPartnerSalesSummary(partnerId: string): Promise<PartnerSalesSummary> {
  const rows = await db.shopPartnerFulfillment.findMany({
    where: {
      partnerId,
      status: { in: ["PAID", "PREPARING", "SHIPPED", "DELIVERED"] },
    },
    select: {
      status: true,
      subtotalAmountToman: true,
      commissionAmountToman: true,
      payoutAmountToman: true,
    },
  });

  let pendingFulfillmentCount = 0;
  let shippedCount = 0;
  let deliveredCount = 0;
  let gross = BigInt(0);
  let commission = BigInt(0);
  let payout = BigInt(0);

  for (const row of rows) {
    if (row.status === "PAID" || row.status === "PREPARING") pendingFulfillmentCount++;
    else if (row.status === "SHIPPED") shippedCount++;
    else if (row.status === "DELIVERED") deliveredCount++;
    gross += row.subtotalAmountToman;
    commission += row.commissionAmountToman;
    payout += row.payoutAmountToman;
  }

  return {
    totalOrders: rows.length,
    pendingFulfillmentCount,
    shippedCount,
    deliveredCount,
    grossSalesToman: gross.toString(),
    commissionToman: commission.toString(),
    netPayoutToman: payout.toString(),
  };
}

async function syncParentOrderStatus(tx: Prisma.TransactionClient, orderId: string): Promise<void> {
  const siblings = await tx.shopPartnerFulfillment.findMany({
    where: { orderId },
    select: { status: true },
  });
  const activeSiblings = siblings.filter((s) => s.status !== "CANCELLED");
  if (activeSiblings.length === 0) return;

  let nextOrderStatus: "DELIVERED" | "SHIPPED" | "PROCESSING" | null = null;
  if (activeSiblings.every((s) => s.status === "DELIVERED")) {
    nextOrderStatus = "DELIVERED";
  } else if (activeSiblings.some((s) => s.status === "SHIPPED" || s.status === "DELIVERED")) {
    nextOrderStatus = "SHIPPED";
  } else if (activeSiblings.some((s) => s.status === "PREPARING")) {
    nextOrderStatus = "PROCESSING";
  }
  if (nextOrderStatus) {
    await tx.shopOrder.update({
      where: { id: orderId },
      data: { status: nextOrderStatus },
    });
  }
}

export async function updatePartnerFulfillment(
  partnerId: string,
  fulfillmentId: string,
  input: {
    status: "PREPARING" | "SHIPPED" | "DELIVERED";
    trackingCode?: string | null;
    carrier?: string | null;
  },
): Promise<PartnerFulfillmentView> {
  const result = await db.$transaction(async (tx) => {
    const current = await tx.shopPartnerFulfillment.findFirst({
      where: { id: fulfillmentId, partnerId },
      select: {
        id: true,
        orderId: true,
        status: true,
        carrier: true,
        trackingCode: true,
        shippedAt: true,
        deliveredAt: true,
      },
    });
    if (!current) throw new PartnerFulfillmentError("not_found");
    if (!canTransitionFulfillmentStatus(current.status, input.status)) {
      throw new PartnerFulfillmentError("invalid_transition");
    }

    const nextTracking = input.trackingCode !== undefined
      ? (input.trackingCode?.trim() || null)
      : current.trackingCode;
    if (input.status === "SHIPPED" && (!nextTracking || nextTracking.length < 4)) {
      throw new PartnerFulfillmentError("tracking_required");
    }

    const now = new Date();
    const updated = await tx.shopPartnerFulfillment.update({
      where: { id: current.id },
      data: {
        status: input.status,
        trackingCode: nextTracking,
        ...(input.carrier !== undefined ? { carrier: input.carrier?.trim() || null } : {}),
        shippedAt: input.status === "SHIPPED" ? (current.shippedAt ?? now) : current.shippedAt,
        deliveredAt: input.status === "DELIVERED" ? (current.deliveredAt ?? now) : current.deliveredAt,
      },
      include: PARTNER_FULFILLMENT_INCLUDE,
    });

    await syncParentOrderStatus(tx, current.orderId);

    return serializePartnerFulfillment(updated);
  });

  if (input.status === "SHIPPED" && result.trackingCode && result.recipientPhone) {
    void notifyOrderShippedSms({
      recipientPhone: result.recipientPhone,
      orderRef: result.orderRef,
      carrier: result.carrier ?? result.shippingMethod,
      trackingCode: result.trackingCode,
    });
  }

  return result;
}

export async function updateAdminFirstPartyFulfillment(
  fulfillmentId: string,
  input: {
    status: "PREPARING" | "SHIPPED" | "DELIVERED";
    trackingCode?: string | null;
    carrier?: string | null;
  },
): Promise<PartnerFulfillmentView> {
  const result = await db.$transaction(async (tx) => {
    const current = await tx.shopPartnerFulfillment.findFirst({
      where: { id: fulfillmentId, partnerId: null },
      select: {
        id: true,
        orderId: true,
        status: true,
        carrier: true,
        trackingCode: true,
        shippedAt: true,
        deliveredAt: true,
      },
    });
    if (!current) throw new PartnerFulfillmentError("not_found");
    if (!canTransitionFulfillmentStatus(current.status, input.status)) {
      throw new PartnerFulfillmentError("invalid_transition");
    }

    const nextTracking = input.trackingCode !== undefined
      ? (input.trackingCode?.trim() || null)
      : current.trackingCode;
    if (input.status === "SHIPPED" && (!nextTracking || nextTracking.length < 4)) {
      throw new PartnerFulfillmentError("tracking_required");
    }

    const now = new Date();
    const updated = await tx.shopPartnerFulfillment.update({
      where: { id: current.id },
      data: {
        status: input.status,
        trackingCode: nextTracking,
        ...(input.carrier !== undefined ? { carrier: input.carrier?.trim() || null } : {}),
        shippedAt: input.status === "SHIPPED" ? (current.shippedAt ?? now) : current.shippedAt,
        deliveredAt: input.status === "DELIVERED" ? (current.deliveredAt ?? now) : current.deliveredAt,
      },
      include: PARTNER_FULFILLMENT_INCLUDE,
    });

    await syncParentOrderStatus(tx, current.orderId);

    return serializePartnerFulfillment(updated);
  });

  if (input.status === "SHIPPED" && result.trackingCode && result.recipientPhone) {
    void notifyOrderShippedSms({
      recipientPhone: result.recipientPhone,
      orderRef: result.orderRef,
      carrier: result.carrier ?? result.shippingMethod,
      trackingCode: result.trackingCode,
    });
  }

  return result;
}

export interface MyShopOrderView {
  id: string;
  orderRef: string;
  status: string;
  paymentStatus: string;
  shippingMethod: string | null;
  shippingPaymentMode: string | null;
  subtotalAmountToman: string;
  shippingAmountToman: string | null;
  totalAmountToman: string | null;
  createdAt: string;
  items: Array<{
    id: string;
    productSlug: string;
    productNameFa: string;
    productNameEn: string;
    variantNameFa: string | null;
    variantNameEn: string | null;
    quantity: number;
    unitPriceAmountToman: string;
    lineTotalAmountToman: string;
  }>;
  fulfillments: Array<{
    id: string;
    partnerBusinessName: string | null;
    status: ShopFulfillmentStatus;
    carrier: string | null;
    trackingCode: string | null;
    shippedAt: string | null;
    deliveredAt: string | null;
    subtotalAmountToman: string;
  }>;
}

export async function listMyShopOrders(userId: string, take = 20): Promise<MyShopOrderView[]> {
  const rows = await db.shopOrder.findMany({
    where: { userId, status: { not: "DRAFT" } },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(Math.trunc(take), 1), 50),
    include: {
      items: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          productSlug: true,
          productNameFa: true,
          productNameEn: true,
          variantNameFa: true,
          variantNameEn: true,
          quantity: true,
          unitPriceAmountToman: true,
          lineTotalAmountToman: true,
        },
      },
      fulfillments: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          partnerBusinessName: true,
          status: true,
          carrier: true,
          trackingCode: true,
          shippedAt: true,
          deliveredAt: true,
          subtotalAmountToman: true,
        },
      },
    },
  });

  return rows.map((order) => ({
    id: order.id,
    orderRef: order.orderRef,
    status: order.status,
    paymentStatus: order.paymentStatus,
    shippingMethod: order.shippingMethod,
    shippingPaymentMode: order.shippingPaymentMode,
    subtotalAmountToman: order.subtotalAmountToman.toString(),
    shippingAmountToman: order.shippingAmountToman?.toString() ?? null,
    totalAmountToman: order.totalAmountToman?.toString() ?? null,
    createdAt: order.createdAt.toISOString(),
    items: order.items.map((item) => ({
      id: item.id,
      productSlug: item.productSlug,
      productNameFa: item.productNameFa,
      productNameEn: item.productNameEn,
      variantNameFa: item.variantNameFa,
      variantNameEn: item.variantNameEn,
      quantity: item.quantity,
      unitPriceAmountToman: item.unitPriceAmountToman.toString(),
      lineTotalAmountToman: item.lineTotalAmountToman.toString(),
    })),
    fulfillments: order.fulfillments.map((f) => ({
      id: f.id,
      partnerBusinessName: f.partnerBusinessName,
      status: f.status,
      carrier: f.carrier,
      trackingCode: f.trackingCode,
      shippedAt: f.shippedAt ? f.shippedAt.toISOString() : null,
      deliveredAt: f.deliveredAt ? f.deliveredAt.toISOString() : null,
      subtotalAmountToman: f.subtotalAmountToman.toString(),
    })),
  }));
}

export type AdminPartnerSettlement = {
  paidOrdersCount: number;
  grossSalesToman: string;
  commissionToman: string;
  payoutToman: string;
};

export async function getAdminPartnerSettlementMap(): Promise<Record<string, AdminPartnerSettlement>> {
  const rows = await db.shopPartnerFulfillment.findMany({
    where: {
      partnerId: { not: null },
      status: { in: ["PAID", "PREPARING", "SHIPPED", "DELIVERED"] },
    },
    select: {
      partnerId: true,
      subtotalAmountToman: true,
      commissionAmountToman: true,
      payoutAmountToman: true,
    },
  });

  const acc = new Map<string, { count: number; gross: bigint; commission: bigint; payout: bigint }>();
  for (const row of rows) {
    if (!row.partnerId) continue;
    const entry = acc.get(row.partnerId) ?? {
      count: 0,
      gross: BigInt(0),
      commission: BigInt(0),
      payout: BigInt(0),
    };
    entry.count += 1;
    entry.gross += row.subtotalAmountToman;
    entry.commission += row.commissionAmountToman;
    entry.payout += row.payoutAmountToman;
    acc.set(row.partnerId, entry);
  }

  const out: Record<string, AdminPartnerSettlement> = {};
  for (const [partnerId, entry] of acc.entries()) {
    out[partnerId] = {
      paidOrdersCount: entry.count,
      grossSalesToman: entry.gross.toString(),
      commissionToman: entry.commission.toString(),
      payoutToman: entry.payout.toString(),
    };
  }
  return out;
}

export type AdminShopOrderFilter = "first_party" | "all" | "ops_review";

export interface AdminShopOrderItemView extends PartnerFulfillmentItemView {
  fulfillmentId: string | null;
  partnerId: string | null;
}

export interface AdminShopOrderFulfillmentView {
  id: string;
  orderId: string;
  partnerId: string | null;
  partnerBusinessName: string | null;
  isFirstParty: boolean;
  status: ShopFulfillmentStatus;
  carrier: string | null;
  trackingCode: string | null;
  commissionRate: number;
  subtotalAmountToman: string;
  commissionAmountToman: string;
  payoutAmountToman: string;
  shippedAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  items: PartnerFulfillmentItemView[];
}

export interface AdminShopOrderView {
  id: string;
  orderRef: string;
  status: ShopOrderStatus;
  paymentStatus: string;
  subtotalAmountToman: string;
  shippingAmountToman: string | null;
  totalAmountToman: string | null;
  shippingMethod: string | null;
  shippingPaymentMode: string | null;
  recipientName: string | null;
  recipientPhone: string | null;
  province: string | null;
  city: string | null;
  addressLine: string | null;
  postalCode: string | null;
  deliveryNote: string | null;
  customerEmail: string | null;
  customerName: string | null;
  opsReview: boolean;
  reconciliationErrors: string[];
  hasFirstPartyFulfillment: boolean;
  createdAt: string;
  updatedAt: string;
  items: AdminShopOrderItemView[];
  fulfillments: AdminShopOrderFulfillmentView[];
}

export interface AdminShopOrdersSummary {
  totalOrders: number;
  readyFirstPartyCount: number;
  shippedCount: number;
  opsReviewCount: number;
}

const VALID_ADMIN_ORDER_STATUSES = new Set<ShopOrderStatus>([
  "AWAITING_PAYMENT",
  "CONFIRMED",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "RETURN_REQUESTED",
  "RETURNED",
]);

const OPS_REVIEW_FILTER_CLAUSE: Prisma.ShopOrderWhereInput = {
  OR: [
    { deliveryNote: { contains: "[OPS_REVIEW:" } },
    { payments: { some: { reconciliationError: { not: null } } } },
  ],
};

export async function listAdminShopOrders(options?: {
  filter?: AdminShopOrderFilter;
  status?: string;
  limit?: number;
}): Promise<AdminShopOrderView[]> {
  const filter: AdminShopOrderFilter = options?.filter ?? "all";
  const take = Math.min(Math.max(Math.trunc(options?.limit ?? 100), 1), 200);
  const rawStatus = options?.status?.trim().toUpperCase();

  const andClauses: Prisma.ShopOrderWhereInput[] = [];

  if (rawStatus && VALID_ADMIN_ORDER_STATUSES.has(rawStatus as ShopOrderStatus)) {
    andClauses.push({ status: rawStatus as ShopOrderStatus });
  } else {
    andClauses.push({ status: { not: "DRAFT" } });
    if (rawStatus && VALID_LIST_STATUSES.has(rawStatus as ShopFulfillmentStatus)) {
      andClauses.push({
        fulfillments: {
          some: {
            status: rawStatus as ShopFulfillmentStatus,
            ...(filter === "first_party" ? { partnerId: null } : {}),
          },
        },
      });
    }
  }

  if (filter === "first_party") {
    andClauses.push({ fulfillments: { some: { partnerId: null } } });
  } else if (filter === "ops_review") {
    andClauses.push(OPS_REVIEW_FILTER_CLAUSE);
  }

  const rows = await db.shopOrder.findMany({
    where: { AND: andClauses },
    orderBy: { createdAt: "desc" },
    take,
    include: {
      user: { select: { email: true, name: true } },
      payments: {
        orderBy: { createdAt: "desc" },
        select: { reconciliationError: true },
      },
      items: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          fulfillmentId: true,
          partnerId: true,
          productSlug: true,
          productNameFa: true,
          productNameEn: true,
          variantNameFa: true,
          variantNameEn: true,
          quantity: true,
          unitPriceAmountToman: true,
          lineTotalAmountToman: true,
        },
      },
      fulfillments: {
        orderBy: { createdAt: "asc" },
        include: {
          items: {
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              productSlug: true,
              productNameFa: true,
              productNameEn: true,
              variantNameFa: true,
              variantNameEn: true,
              quantity: true,
              unitPriceAmountToman: true,
              lineTotalAmountToman: true,
            },
          },
        },
      },
    },
  });

  return rows.map((order) => {
    const reconciliationErrors = Array.from(
      new Set(
        order.payments
          .map((p) => p.reconciliationError?.trim())
          .filter((err): err is string => Boolean(err)),
      ),
    );
    const opsReview =
      Boolean(order.deliveryNote?.includes("[OPS_REVIEW:")) || reconciliationErrors.length > 0;

    return {
      id: order.id,
      orderRef: order.orderRef,
      status: order.status,
      paymentStatus: order.paymentStatus,
      subtotalAmountToman: order.subtotalAmountToman.toString(),
      shippingAmountToman: order.shippingAmountToman?.toString() ?? null,
      totalAmountToman: order.totalAmountToman?.toString() ?? null,
      shippingMethod: order.shippingMethod,
      shippingPaymentMode: order.shippingPaymentMode,
      recipientName: order.recipientName,
      recipientPhone: order.recipientPhone,
      province: order.province,
      city: order.city,
      addressLine: order.addressLine,
      postalCode: order.postalCode,
      deliveryNote: order.deliveryNote,
      customerEmail: order.user?.email ?? null,
      customerName: order.user?.name ?? null,
      opsReview,
      reconciliationErrors,
      hasFirstPartyFulfillment: order.fulfillments.some((f) => f.partnerId === null),
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
      items: order.items.map((item) => ({
        id: item.id,
        fulfillmentId: item.fulfillmentId,
        partnerId: item.partnerId,
        productSlug: item.productSlug,
        productNameFa: item.productNameFa,
        productNameEn: item.productNameEn,
        variantNameFa: item.variantNameFa,
        variantNameEn: item.variantNameEn,
        quantity: item.quantity,
        unitPriceAmountToman: item.unitPriceAmountToman.toString(),
        lineTotalAmountToman: item.lineTotalAmountToman.toString(),
      })),
      fulfillments: order.fulfillments.map((f) => ({
        id: f.id,
        orderId: f.orderId,
        partnerId: f.partnerId,
        partnerBusinessName: f.partnerBusinessName,
        isFirstParty: f.partnerId === null,
        status: f.status,
        carrier: f.carrier,
        trackingCode: f.trackingCode,
        commissionRate: f.commissionRate,
        subtotalAmountToman: f.subtotalAmountToman.toString(),
        commissionAmountToman: f.commissionAmountToman.toString(),
        payoutAmountToman: f.payoutAmountToman.toString(),
        shippedAt: f.shippedAt ? f.shippedAt.toISOString() : null,
        deliveredAt: f.deliveredAt ? f.deliveredAt.toISOString() : null,
        createdAt: f.createdAt.toISOString(),
        items: f.items.map((item) => ({
          id: item.id,
          productSlug: item.productSlug,
          productNameFa: item.productNameFa,
          productNameEn: item.productNameEn,
          variantNameFa: item.variantNameFa,
          variantNameEn: item.variantNameEn,
          quantity: item.quantity,
          unitPriceAmountToman: item.unitPriceAmountToman.toString(),
          lineTotalAmountToman: item.lineTotalAmountToman.toString(),
        })),
      })),
    };
  });
}

export async function getAdminShopOrdersSummary(): Promise<AdminShopOrdersSummary> {
  const [totalOrders, readyFirstPartyCount, shippedCount, opsReviewCount] = await Promise.all([
    db.shopOrder.count({ where: { status: { not: "DRAFT" } } }),
    db.shopPartnerFulfillment.count({
      where: {
        partnerId: null,
        status: { in: ["PAID", "PREPARING"] },
      },
    }),
    db.shopOrder.count({
      where: {
        status: { in: ["SHIPPED", "DELIVERED"] },
      },
    }),
    db.shopOrder.count({
      where: {
        AND: [{ status: { not: "DRAFT" } }, OPS_REVIEW_FILTER_CLAUSE],
      },
    }),
  ]);

  return {
    totalOrders,
    readyFirstPartyCount,
    shippedCount,
    opsReviewCount,
  };
}
