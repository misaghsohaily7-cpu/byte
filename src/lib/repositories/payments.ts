/**
 * BYTE CLUB — payments repository (R5b Phase 2).
 *
 * The ONLY module that touches the Payment table (project convention —
 * cf. comments.ts). API routes and pages never import db directly for
 * payments.
 *
 * Lifecycle rules from the owner spec:
 *   createPayment → row status "pending"
 *   verifyPayment → "paid" | "cancelled" | "failed"  (providerRef saved
 *   EITHER WAY — audit trail). Transitions out of "pending" are guarded
 *   via updateMany({ status: "pending" }) so a double callback can never
 *   flip a terminal row (idempotent settle).
 */
import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { randomBytes, randomUUID } from "node:crypto";
import { notifyOrderPaidSms } from "@/lib/sms/transactional";

export type PaymentStatus = "pending" | "paid" | "failed" | "cancelled";

const LATE_SETTLEMENT_STOCK_INSUFFICIENT_CODE = "late_settlement_stock_insufficient";
const LATE_SETTLEMENT_OPS_FLAG = `[OPS_REVIEW:${LATE_SETTLEMENT_STOCK_INSUFFICIENT_CODE}]`;

/** OUR order reference — collision-safe, cryptographically unguessable, uppercase. */
export function newOrderRef(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rnd = randomBytes(12).toString("hex").toUpperCase();
  return `BYTE-${ts}-${rnd}`;
}

/**
 * Row shape the API/pages consume — deliberately narrow (never leak the
 * raw Prisma row / user linkage beyond what the surface needs).
 */
export interface PaymentView {
  orderRef: string;
  userId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  provider: string;
  providerRef: string | null;
  planNameFa: string | null;
  planNameEn: string | null;
  planInterval: string | null;
  shopOrderRef?: string | null;
  createdAt: string;
  membershipPeriod: { startedAt: string; expiresAt: string } | null;
}

export interface CheckoutPlanSnapshot {
  planId: string;
  planNameFa: string;
  planNameEn: string;
  planInterval: string;
  planAccessLevel: string;
  periodDays: number;
  entitlementSnapshot: Prisma.InputJsonValue;
}

/** Narrow, owner-scoped payment history for the account dashboard. */
export interface MyPaymentHistoryRow {
  orderRef: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: string;
  planNameFa: string | null;
  planNameEn: string | null;
  shopOrderRef?: string | null;
  membershipPeriod: { startedAt: string; expiresAt: string } | null;
}

const MAX_RECONCILIATION_ATTEMPTS = 8;
const RECONCILIATION_LEASE_MS = 30_000;

export interface PaymentReconciliationQueueRow {
  orderRef: string;
  amount: number;
  currency: string;
  provider: string;
  status: string;
  planNameFa: string | null;
  planNameEn: string | null;
  reconciliationAttempts: number;
  reconciliationError: string | null;
  user: { email: string; username: string | null };
  hasGatewayReference: boolean;
  createdAt: string;
  lastAttemptAt: string | null;
  nextAttemptAt: string | null;
  isBeingChecked: boolean;
}

/** Oldest uncertain checkouts first; provider authority itself stays private. */
export async function listPaymentReconciliationQueue(take = 100): Promise<PaymentReconciliationQueueRow[]> {
  const rows = await db.payment.findMany({
    where: { status: "pending" },
    orderBy: [{ createdAt: "asc" }],
    take: Math.min(Math.max(Math.trunc(take), 1), 200),
    select: {
      orderRef: true,
      amount: true,
      currency: true,
      provider: true,
      status: true,
      gatewayRef: true,
      createdAt: true,
      planNameFa: true,
      planNameEn: true,
      reconciliationAttempts: true,
      reconciliationLastAttemptAt: true,
      reconciliationNextAttemptAt: true,
      reconciliationError: true,
      reconciliationLeaseUntil: true,
      user: { select: { email: true, username: true } },
    },
  });
  return rows.map(({ gatewayRef, reconciliationLeaseUntil, reconciliationLastAttemptAt, reconciliationNextAttemptAt, createdAt, ...row }) => ({
    ...row,
    hasGatewayReference: Boolean(gatewayRef),
    createdAt: createdAt.toISOString(),
    lastAttemptAt: reconciliationLastAttemptAt?.toISOString() ?? null,
    nextAttemptAt: reconciliationNextAttemptAt?.toISOString() ?? null,
    isBeingChecked: Boolean(reconciliationLeaseUntil && reconciliationLeaseUntil > new Date()),
  }));
}

/** Due rows for the scheduled worker; candidates stay bounded and oldest-first. */
export async function listDuePaymentReconciliations(now = new Date(), take = 20) {
  const rows = await db.payment.findMany({
    where: {
      status: "pending",
      gatewayRef: { not: null },
      reconciliationAttempts: { lt: MAX_RECONCILIATION_ATTEMPTS },
      AND: [
        { OR: [{ reconciliationNextAttemptAt: null }, { reconciliationNextAttemptAt: { lte: now } }] },
        { OR: [{ reconciliationLeaseUntil: null }, { reconciliationLeaseUntil: { lte: now } }] },
      ],
    },
    orderBy: [{ createdAt: "asc" }],
    take: Math.min(Math.max(Math.trunc(take), 1), 20),
    select: { orderRef: true },
  });
  return rows.map((row) => row.orderRef);
}

export async function setPaymentReconciliationError(orderRef: string, error: string) {
  const result = await db.payment.updateMany({
    where: { orderRef, status: "pending", reconciliationLeaseToken: null },
    data: { reconciliationError: error },
  });
  return result.count === 1;
}

/** Claim with a database lease so two app instances cannot verify one row at once. */
export async function claimPaymentReconciliation(orderRef: string, options: { now?: Date; force?: boolean } = {}) {
  const now = options.now ?? new Date();
  const token = randomUUID();
  const conditions: Prisma.PaymentWhereInput[] = [
    { OR: [{ reconciliationLeaseUntil: null }, { reconciliationLeaseUntil: { lte: now } }] },
    { reconciliationAttempts: { lt: MAX_RECONCILIATION_ATTEMPTS } },
  ];
  if (!options.force) {
    conditions.push({ OR: [{ reconciliationNextAttemptAt: null }, { reconciliationNextAttemptAt: { lte: now } }] });
  }
  const claimed = await db.payment.updateMany({
    where: { orderRef, status: "pending", AND: conditions },
    data: {
      reconciliationAttempts: { increment: 1 },
      reconciliationLastAttemptAt: now,
      reconciliationNextAttemptAt: null,
      reconciliationError: null,
      reconciliationLeaseToken: token,
      reconciliationLeaseUntil: new Date(now.getTime() + RECONCILIATION_LEASE_MS),
    },
  });
  if (claimed.count !== 1) return null;
  return { token, now };
}

/** Record a stable error code and capped exponential retry time; never store provider secrets. */
export async function finishPaymentReconciliation(
  orderRef: string,
  token: string,
  result: { error?: string | null; now?: Date } = {},
) {
  const now = result.now ?? new Date();
  const row = await db.payment.findFirst({
    where: { orderRef, reconciliationLeaseToken: token },
    select: { reconciliationAttempts: true },
  });
  if (!row) return false;
  const attempt = row.reconciliationAttempts;
  const delayMs = Math.min(60 * 60_000, 30_000 * 2 ** Math.max(0, attempt - 1));
  const updated = await db.payment.updateMany({
    where: { orderRef, reconciliationLeaseToken: token },
    data: {
      reconciliationError: result.error ?? null,
      reconciliationNextAttemptAt: result.error && attempt < MAX_RECONCILIATION_ATTEMPTS ? new Date(now.getTime() + delayMs) : null,
      reconciliationLeaseToken: null,
      reconciliationLeaseUntil: null,
    },
  });
  return updated.count === 1;
}

function toView(row: {
  orderRef: string;
  userId: string;
  amount: number;
  currency: string;
  status: string;
  provider: string;
  providerRef: string | null;
  planNameFa: string | null;
  planNameEn: string | null;
  planInterval: string | null;
  createdAt: Date;
  shopOrder?: { orderRef: string } | null;
  membershipPeriod?: { startedAt: Date; expiresAt: Date } | null;
}): PaymentView {
  return {
    orderRef: row.orderRef,
    userId: row.userId,
    amount: row.amount,
    currency: row.currency,
    status: row.status as PaymentStatus,
    provider: row.provider,
    providerRef: row.providerRef,
    planNameFa: row.planNameFa,
    planNameEn: row.planNameEn,
    planInterval: row.planInterval,
    ...(row.shopOrder ? { shopOrderRef: row.shopOrder.orderRef } : {}),
    createdAt: row.createdAt.toISOString(),
    membershipPeriod: row.membershipPeriod ? {
      startedAt: row.membershipPeriod.startedAt.toISOString(),
      expiresAt: row.membershipPeriod.expiresAt.toISOString(),
    } : null,
  };
}

/** Create a pending shop-order payment row (lifecycle step 1). */
export async function createPendingShopPayment(input: {
  userId: string;
  shopOrderId: string;
  amount: number;
  currency: string;
  provider: string;
}): Promise<PaymentView> {
  const row = await db.payment.create({
    data: {
      userId: input.userId,
      shopOrderId: input.shopOrderId,
      orderRef: newOrderRef(),
      amount: input.amount,
      currency: input.currency,
      status: "pending",
      provider: input.provider,
    },
    include: { shopOrder: { select: { orderRef: true } } },
  });
  return toView(row);
}

/** Create the pending row (lifecycle step 1). Provider recorded per row. */
export async function createPendingPayment(input: {
  userId: string;
  amount: number;
  currency: string;
  provider: string;
  plan: CheckoutPlanSnapshot;
}): Promise<PaymentView> {
  const row = await db.payment.create({
    data: {
      userId: input.userId,
      orderRef: newOrderRef(),
      amount: input.amount,
      currency: input.currency,
      status: "pending",
      provider: input.provider,
      planId: input.plan.planId,
      planNameFa: input.plan.planNameFa,
      planNameEn: input.plan.planNameEn,
      planInterval: input.plan.planInterval,
      planAccessLevel: input.plan.planAccessLevel,
      periodDays: input.plan.periodDays,
      entitlementSnapshot: input.plan.entitlementSnapshot,
    },
  });
  return toView(row);
}

/** Persist the gateway's checkout authority before redirecting the customer. */
export async function setPaymentGatewayRef(orderRef: string, gatewayRef: string): Promise<void> {
  await db.payment.updateMany({
    where: { orderRef, status: "pending" },
    data: { gatewayRef, reconciliationError: null, reconciliationNextAttemptAt: null },
  });
}

/** Internal callback-only row; never return this authority in public APIs. */
export async function getPaymentForVerification(orderRef: string) {
  return db.payment.findUnique({
    where: { orderRef },
    select: {
      orderRef: true,
      userId: true,
      status: true,
      provider: true,
      amount: true,
      currency: true,
      gatewayRef: true,
      planId: true,
      periodDays: true,
      planAccessLevel: true,
      planNameFa: true,
      planNameEn: true,
      planInterval: true,
      reconciliationAttempts: true,
      reconciliationNextAttemptAt: true,
      reconciliationLeaseUntil: true,
    },
  });
}

/** Fetch one payment by OUR reference. */
export async function getPaymentByOrderRef(
  orderRef: string,
): Promise<PaymentView | null> {
  const row = await db.payment.findUnique({
    where: { orderRef },
    include: {
      shopOrder: { select: { orderRef: true } },
      membershipPeriod: { select: { startedAt: true, expiresAt: true } },
    },
  });
  return row ? toView(row) : null;
}

/**
 * The signed-in user's payment attempts, newest first. The dashboard gets
 * only receipt-safe fields; provider references and internal user IDs stay
 * out of the response. This is payment history, not a shop order ledger.
 */
export async function listMyPayments(
  userId: string,
  take = 50,
): Promise<MyPaymentHistoryRow[]> {
  const rows = await db.payment.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(Math.trunc(take), 1), 100),
    select: {
      orderRef: true,
      amount: true,
      currency: true,
      status: true,
      createdAt: true,
      planNameFa: true,
      planNameEn: true,
      shopOrder: { select: { orderRef: true } },
      membershipPeriod: { select: { startedAt: true, expiresAt: true } },
    },
  });

  return rows.map((row) => ({
    orderRef: row.orderRef,
    amount: row.amount,
    currency: row.currency,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    planNameFa: row.planNameFa,
    planNameEn: row.planNameEn,
    ...(row.shopOrder ? { shopOrderRef: row.shopOrder.orderRef } : {}),
    membershipPeriod: row.membershipPeriod ? {
      startedAt: row.membershipPeriod.startedAt.toISOString(),
      expiresAt: row.membershipPeriod.expiresAt.toISOString(),
    } : null,
  }));
}

/**
 * Lifecycle step 2 — settle from "pending" ONLY. Mapping per the owner
 * spec: paid → "paid"; not paid + raw outcome "cancelled" → "cancelled"
 * (the user aborted at the gateway); anything else → "failed".
 * providerRef persists for every outcome. Idempotent: a terminal row is
 * returned untouched (updateMany guard), never re-flipped.
 */
export async function settlePaymentFromPending(
  orderRef: string,
  result: { paid: boolean; providerRef: string | null; rawOutcome?: string },
  clock: () => Date = () => new Date(),
): Promise<PaymentView | null> {
  const status: PaymentStatus = result.paid
    ? "paid"
    : result.rawOutcome === "cancelled"
      ? "cancelled"
      : "failed";
  let paidShopOrderSms: {
    recipientPhone: string;
    orderRef: string;
    totalToman: string;
  } | null = null;
  await db.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { orderRef } });
    if (!payment || payment.status !== "pending") return;

    // Serialize checkouts for one account. READ COMMITTED is intentional:
    // after this lock is acquired, subsequent statements see the previous
    // checkout's committed subscription writes before calculating the next
    // renewal. A serializable snapshot taken before waiting on this lock could
    // still be stale and force avoidable callback retries.
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${payment.userId} FOR UPDATE`;
    const claimed = await tx.payment.updateMany({
      where: { orderRef, status: "pending" },
      data: {
        status,
        providerRef: result.providerRef,
        reconciliationLeaseToken: null,
        reconciliationLeaseUntil: null,
        reconciliationNextAttemptAt: null,
      },
    });
    if (claimed.count !== 1) return;

    if (payment.shopOrderId) {
      paidShopOrderSms = await settleShopOrderFromPayment(tx, {
        orderRef,
        shopOrderId: payment.shopOrderId,
        userId: payment.userId,
        paid: result.paid,
        outcomeStatus: status,
        paymentAmountToman: payment.amount,
      });
      return;
    }

    if (!result.paid || !payment.planId || !payment.periodDays) return;

    const now = clock();
    const periodMs = payment.periodDays * 86_400_000;
    const [active, scheduled] = await Promise.all([
      tx.subscription.findFirst({
        where: {
          userId: payment.userId,
          status: "active",
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        orderBy: [{ createdAt: "desc" }],
      }),
      tx.subscription.findFirst({
        where: { userId: payment.userId, status: "scheduled" },
        orderBy: [{ expiresAt: "desc" }],
      }),
    ]);

    let subscriptionId: string;
    let periodStartedAt: Date;
    let periodExpiresAt: Date;
    let isRenewal = false;
    if (active && active.expiresAt) {
      const activePlan = await tx.membershipPlan.findUnique({ where: { id: active.planId }, select: { accessLevel: true } });
      if (activePlan?.accessLevel === payment.planAccessLevel) {
        isRenewal = true;
        const previousExpiry = active.expiresAt;
        const base = previousExpiry.getTime() > now.getTime() ? previousExpiry : now;
        const newExpiry = new Date(base.getTime() + periodMs);
        periodStartedAt = base;
        periodExpiresAt = newExpiry;
        await tx.subscription.update({
          where: { id: active.id },
          data: { planId: payment.planId, expiresAt: newExpiry, source: "gateway", gatewayRef: result.providerRef, entitlementSnapshot: payment.entitlementSnapshot ?? Prisma.JsonNull },
        });
        subscriptionId = active.id;
        const delta = newExpiry.getTime() - previousExpiry.getTime();
        if (delta > 0) {
          const futurePeriods = await tx.subscription.findMany({
            where: {
              userId: payment.userId,
              status: "scheduled",
              startedAt: { gte: previousExpiry },
            },
            orderBy: [{ startedAt: "asc" }, { createdAt: "asc" }],
            select: { id: true, startedAt: true, expiresAt: true },
          });
          for (const future of futurePeriods) {
            await tx.subscription.update({
              where: { id: future.id },
              data: {
                startedAt: new Date(future.startedAt.getTime() + delta),
                expiresAt: future.expiresAt ? new Date(future.expiresAt.getTime() + delta) : null,
              },
            });
          }
          const futureLedgerPeriods = await tx.membershipPeriod.findMany({
            where: { userId: payment.userId, startedAt: { gte: previousExpiry } },
            select: { id: true, startedAt: true, expiresAt: true },
          });
          for (const future of futureLedgerPeriods) {
            const nextStartedAt = new Date(future.startedAt.getTime() + delta);
            const nextExpiresAt = new Date(future.expiresAt.getTime() + delta);
            await tx.membershipPeriodAdjustment.create({
              data: {
                membershipPeriodId: future.id,
                previousStartedAt: future.startedAt,
                previousExpiresAt: future.expiresAt,
                nextStartedAt,
                nextExpiresAt,
                reason: "earlier_term_renewal",
              },
            });
            await tx.membershipPeriod.update({
              where: { id: future.id },
              data: {
                startedAt: nextStartedAt,
                expiresAt: nextExpiresAt,
              },
            });
          }
        }
      } else {
        const period = await scheduleTierChange(tx, payment, active.expiresAt, scheduled, periodMs, result.providerRef);
        subscriptionId = period.subscriptionId;
        periodStartedAt = period.startedAt;
        periodExpiresAt = period.expiresAt;
      }
    } else if (active && active.expiresAt === null) {
      // Preserve lifetime access. A paid higher tier is activated separately;
      // there is no end date against which a deferred change could be scheduled.
      const created = await tx.subscription.create({
        data: {
          userId: payment.userId,
          planId: payment.planId,
          status: "active",
          startedAt: now,
          expiresAt: new Date(now.getTime() + periodMs),
          source: "gateway",
          gatewayRef: result.providerRef,
          entitlementSnapshot: payment.entitlementSnapshot ?? Prisma.JsonNull,
        },
      });
      subscriptionId = created.id;
      periodStartedAt = now;
      periodExpiresAt = new Date(now.getTime() + periodMs);
    } else if (scheduled) {
      const startAt = scheduled.expiresAt && scheduled.expiresAt > now ? scheduled.expiresAt : now;
      const period = await scheduleTierChange(tx, payment, startAt, scheduled, periodMs, result.providerRef);
      subscriptionId = period.subscriptionId;
      periodStartedAt = period.startedAt;
      periodExpiresAt = period.expiresAt;
    } else {
      periodStartedAt = now;
      periodExpiresAt = new Date(now.getTime() + periodMs);
      const created = await tx.subscription.create({
        data: {
          userId: payment.userId,
          planId: payment.planId,
          status: "active",
          startedAt: now,
          expiresAt: periodExpiresAt,
          source: "gateway",
          gatewayRef: result.providerRef,
          entitlementSnapshot: payment.entitlementSnapshot ?? Prisma.JsonNull,
        },
      });
      subscriptionId = created.id;
    }
    await tx.payment.update({ where: { orderRef }, data: { subscriptionId } });
    await tx.membershipPeriod.create({
      data: {
        userId: payment.userId,
        subscriptionId,
        paymentId: payment.id,
        planId: payment.planId,
        planNameFa: payment.planNameFa,
        planNameEn: payment.planNameEn,
        planInterval: payment.planInterval,
        accessLevel: payment.planAccessLevel,
        entitlementSnapshot: payment.entitlementSnapshot ?? Prisma.JsonNull,
        periodDays: payment.periodDays,
        amount: payment.amount,
        currency: payment.currency,
        startedAt: periodStartedAt,
        expiresAt: periodExpiresAt,
      },
    });
    await tx.clubEvent.create({
      data: { userId: payment.userId, event: "payment_paid", tier: payment.planAccessLevel, planId: payment.planId },
    });
    if (isRenewal) {
      await tx.clubEvent.create({
        data: { userId: payment.userId, event: "renewal", tier: payment.planAccessLevel, planId: payment.planId },
      });
    }
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
    timeout: 15_000,
    maxWait: 10_000,
  });
  if (paidShopOrderSms) {
    void notifyOrderPaidSms(paidShopOrderSms);
  }
  return getPaymentByOrderRef(orderRef);
}

async function decrementLateShopOrderStock(
  tx: Prisma.TransactionClient,
  shopOrderId: string,
): Promise<{ ok: boolean; deliveryNote: string | null }> {
  const order = await tx.shopOrder.findUnique({
    where: { id: shopOrderId },
    select: {
      deliveryNote: true,
      items: {
        select: {
          productId: true,
          variantId: true,
          quantity: true,
          product: { select: { id: true, stockQuantity: true, reservedQuantity: true } },
          variant: { select: { id: true, stockQuantity: true, reservedQuantity: true } },
        },
      },
    },
  });
  const deliveryNote = order?.deliveryNote ?? null;
  if (!order) {
    return { ok: false, deliveryNote };
  }

  const demands = new Map<string, { target: "PRODUCT" | "VARIANT"; id: string; quantity: number }>();
  for (const item of order.items) {
    if (item.variantId) {
      if (!item.variant) return { ok: false, deliveryNote };
      if (item.variant.stockQuantity != null) {
        const key = `V:${item.variant.id}`;
        const prev = demands.get(key);
        demands.set(key, {
          target: "VARIANT",
          id: item.variant.id,
          quantity: (prev?.quantity ?? 0) + item.quantity,
        });
        continue;
      }
    }
    if (!item.productId || !item.product) {
      return { ok: false, deliveryNote };
    }
    if (item.product.stockQuantity != null) {
      const key = `P:${item.product.id}`;
      const prev = demands.get(key);
      demands.set(key, {
        target: "PRODUCT",
        id: item.product.id,
        quantity: (prev?.quantity ?? 0) + item.quantity,
      });
    }
  }

  if (demands.size === 0) {
    return { ok: true, deliveryNote };
  }

  // Deterministic lock order: P:* before V:* (matches shop-orders.ts).
  const ordered = [...demands.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, demand]) => demand);

  for (const demand of ordered) {
    if (demand.target === "PRODUCT") {
      await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${demand.id} FOR UPDATE`;
    } else {
      await tx.$queryRaw`SELECT "id" FROM "ProductVariant" WHERE "id" = ${demand.id} FOR UPDATE`;
    }
  }

  type LockedStockRow = { id: string; stockQuantity: number | null; reservedQuantity: number };
  const productIds = ordered.filter((d) => d.target === "PRODUCT").map((d) => d.id);
  const variantIds = ordered.filter((d) => d.target === "VARIANT").map((d) => d.id);
  const [lockedProducts, lockedVariants]: [LockedStockRow[], LockedStockRow[]] = await Promise.all([
    productIds.length > 0
      ? tx.product.findMany({
          where: { id: { in: productIds } },
          select: { id: true, stockQuantity: true, reservedQuantity: true },
        })
      : Promise.resolve([]),
    variantIds.length > 0
      ? tx.productVariant.findMany({
          where: { id: { in: variantIds } },
          select: { id: true, stockQuantity: true, reservedQuantity: true },
        })
      : Promise.resolve([]),
  ]);
  const productMap = new Map(lockedProducts.map((p): [string, LockedStockRow] => [p.id, p]));
  const variantMap = new Map(lockedVariants.map((v): [string, LockedStockRow] => [v.id, v]));

  const toDecrement: Array<{ target: "PRODUCT" | "VARIANT"; id: string; quantity: number; requiredStock: number }> = [];
  for (const demand of ordered) {
    const row = demand.target === "PRODUCT" ? productMap.get(demand.id) : variantMap.get(demand.id);
    if (!row) return { ok: false, deliveryNote };
    if (row.stockQuantity == null) continue;
    const requiredStock = row.reservedQuantity + demand.quantity;
    if (row.stockQuantity < requiredStock) {
      return { ok: false, deliveryNote };
    }
    toDecrement.push({ ...demand, requiredStock });
  }

  const applied: Array<{ target: "PRODUCT" | "VARIANT"; id: string; quantity: number }> = [];
  for (const entry of toDecrement) {
    const updated = entry.target === "PRODUCT"
      ? await tx.product.updateMany({
          where: { id: entry.id, stockQuantity: { gte: entry.requiredStock } },
          data: { stockQuantity: { decrement: entry.quantity } },
        })
      : await tx.productVariant.updateMany({
          where: { id: entry.id, stockQuantity: { gte: entry.requiredStock } },
          data: { stockQuantity: { decrement: entry.quantity } },
        });
    if (updated.count !== 1) {
      for (const prev of applied) {
        if (prev.target === "PRODUCT") {
          await tx.product.updateMany({
            where: { id: prev.id },
            data: { stockQuantity: { increment: prev.quantity } },
          });
        } else {
          await tx.productVariant.updateMany({
            where: { id: prev.id },
            data: { stockQuantity: { increment: prev.quantity } },
          });
        }
      }
      return { ok: false, deliveryNote };
    }
    applied.push({ target: entry.target, id: entry.id, quantity: entry.quantity });
  }

  for (const entry of applied) {
    if (entry.target === "PRODUCT") {
      await tx.product.updateMany({
        where: { id: entry.id, stockQuantity: { lte: 0 } },
        data: { inStock: false },
      });
    }
  }

  return { ok: true, deliveryNote };
}

async function settleShopOrderFromPayment(
  tx: Prisma.TransactionClient,
  input: {
    orderRef: string;
    shopOrderId: string;
    userId: string;
    paid: boolean;
    outcomeStatus: PaymentStatus;
    paymentAmountToman: number;
  },
): Promise<{ recipientPhone: string; orderRef: string; totalToman: string } | null> {
  const reservation = await tx.shopInventoryReservation.findFirst({
    where: { orderId: input.shopOrderId, status: "ACTIVE" },
    include: {
      items: {
        select: {
          target: true,
          quantity: true,
          productId: true,
          variantId: true,
          orderItem: { select: { productId: true, variantId: true } },
        },
      },
    },
  });

  if (input.paid) {
    let reservationCommitted = false;
    if (reservation) {
      const committed = await tx.shopInventoryReservation.updateMany({
        where: { id: reservation.id, status: "ACTIVE" },
        data: { status: "COMMITTED" },
      });
      if (committed.count === 1) {
        reservationCommitted = true;
        const sortedItems = [...reservation.items].sort((a, b) => {
          const aKey = a.target === "PRODUCT" ? `P:${a.productId ?? a.orderItem.productId ?? ""}` : `V:${a.variantId ?? a.orderItem.variantId ?? ""}`;
          const bKey = b.target === "PRODUCT" ? `P:${b.productId ?? b.orderItem.productId ?? ""}` : `V:${b.variantId ?? b.orderItem.variantId ?? ""}`;
          return aKey.localeCompare(bKey);
        });
        for (const item of sortedItems) {
          const productId = item.productId ?? item.orderItem.productId;
          const variantId = item.variantId ?? item.orderItem.variantId;
          if (item.target === "PRODUCT" && productId) {
            await tx.product.updateMany({
              where: { id: productId, reservedQuantity: { gte: item.quantity }, stockQuantity: { gte: item.quantity } },
              data: {
                reservedQuantity: { decrement: item.quantity },
                stockQuantity: { decrement: item.quantity },
              },
            });
            await tx.product.updateMany({
              where: { id: productId, stockQuantity: { lte: 0 } },
              data: { inStock: false },
            });
          } else if (item.target === "VARIANT" && variantId) {
            await tx.productVariant.updateMany({
              where: { id: variantId, reservedQuantity: { gte: item.quantity }, stockQuantity: { gte: item.quantity } },
              data: {
                reservedQuantity: { decrement: item.quantity },
                stockQuantity: { decrement: item.quantity },
              },
            });
          }
        }
      }
    }

    if (!reservationCommitted) {
      const stockResult = await decrementLateShopOrderStock(tx, input.shopOrderId);
      if (!stockResult.ok) {
        const existingNote = stockResult.deliveryNote?.trim() ?? "";
        const nextNote = existingNote.includes(LATE_SETTLEMENT_OPS_FLAG)
          ? existingNote
          : existingNote
            ? `${existingNote}\n${LATE_SETTLEMENT_OPS_FLAG}`
            : LATE_SETTLEMENT_OPS_FLAG;
        await tx.shopOrder.update({
          where: { id: input.shopOrderId },
          data: {
            paymentStatus: "PAID",
            deliveryNote: nextNote,
          },
        });
        await tx.payment.update({
          where: { orderRef: input.orderRef },
          data: { reconciliationError: LATE_SETTLEMENT_STOCK_INSUFFICIENT_CODE },
        });
        console.warn("[payments] late shop payment settled with insufficient stock; flagged for ops review", {
          orderRef: input.orderRef,
          shopOrderId: input.shopOrderId,
        });
        return null;
      }
    }

    const confirmedOrder = await tx.shopOrder.update({
      where: { id: input.shopOrderId },
      data: { status: "CONFIRMED", paymentStatus: "PAID" },
      select: {
        orderRef: true,
        recipientPhone: true,
        totalAmountToman: true,
      },
    });
    await tx.shopPartnerFulfillment.updateMany({
      where: { orderId: input.shopOrderId, status: "PENDING_PAYMENT" },
      data: { status: "PAID" },
    });

    const orderItems = await tx.shopOrderItem.findMany({
      where: { orderId: input.shopOrderId, productId: { not: null } },
      select: { productId: true },
    });
    const purchasedProductIds = [...new Set(orderItems.flatMap((row) => row.productId ? [row.productId] : []))];
    if (purchasedProductIds.length > 0) {
      await tx.shopCartItem.deleteMany({
        where: { cart: { userId: input.userId }, productId: { in: purchasedProductIds } },
      });
    }
    const recipientPhone = confirmedOrder?.recipientPhone?.trim() ?? "";
    if (!recipientPhone) return null;
    return {
      recipientPhone,
      orderRef: confirmedOrder?.orderRef ?? input.orderRef,
      totalToman:
        confirmedOrder?.totalAmountToman != null
          ? confirmedOrder.totalAmountToman.toString()
          : String(input.paymentAmountToman),
    };
  }

  await tx.shopOrder.update({
    where: { id: input.shopOrderId },
    data: {
      status: "CANCELLED",
      paymentStatus: input.outcomeStatus === "cancelled" ? "CANCELLED" : "FAILED",
    },
  });
  await tx.shopPartnerFulfillment.updateMany({
    where: { orderId: input.shopOrderId, status: "PENDING_PAYMENT" },
    data: { status: "CANCELLED" },
  });

  if (reservation) {
    const released = await tx.shopInventoryReservation.updateMany({
      where: { id: reservation.id, status: "ACTIVE" },
      data: { status: "RELEASED" },
    });
    if (released.count === 1) {
      for (const item of reservation.items) {
        const productId = item.productId ?? item.orderItem.productId;
        const variantId = item.variantId ?? item.orderItem.variantId;
        if (item.target === "PRODUCT" && productId) {
          await tx.product.updateMany({
            where: { id: productId, reservedQuantity: { gte: item.quantity } },
            data: { reservedQuantity: { decrement: item.quantity } },
          });
        } else if (item.target === "VARIANT" && variantId) {
          await tx.productVariant.updateMany({
            where: { id: variantId, reservedQuantity: { gte: item.quantity } },
            data: { reservedQuantity: { decrement: item.quantity } },
          });
        }
      }
    }
  }
  return null;
}

async function scheduleTierChange(
  tx: Prisma.TransactionClient,
  payment: { userId: string; planId: string | null; planAccessLevel: string | null; planNameFa: string | null; planNameEn: string | null; entitlementSnapshot: Prisma.JsonValue | null },
  startsAt: Date,
  previous: { id: string; planId: string; startedAt: Date; expiresAt: Date | null } | null,
  periodMs: number,
  providerRef: string | null,
): Promise<{ subscriptionId: string; startedAt: Date; expiresAt: Date }> {
  const target = await tx.membershipPlan.findUnique({ where: { id: payment.planId! }, select: { accessLevel: true } });
  if (previous?.expiresAt) {
    const previousPlan = await tx.membershipPlan.findUnique({ where: { id: previous.planId }, select: { accessLevel: true } });
    if (previousPlan?.accessLevel === target?.accessLevel) {
      const nextStart = previous.expiresAt > startsAt ? previous.expiresAt : startsAt;
      const nextExpiry = new Date(nextStart.getTime() + periodMs);
      await tx.subscription.update({
        where: { id: previous.id },
        data: { planId: payment.planId!, startedAt: nextStart, expiresAt: nextExpiry, gatewayRef: providerRef, entitlementSnapshot: payment.entitlementSnapshot ?? Prisma.JsonNull },
      });
      return { subscriptionId: previous.id, startedAt: nextStart, expiresAt: nextExpiry };
    }
    startsAt = previous.expiresAt > startsAt ? previous.expiresAt : startsAt;
  }
  const created = await tx.subscription.create({
    data: {
      userId: payment.userId,
      planId: payment.planId!,
      status: "scheduled",
      startedAt: startsAt,
      expiresAt: new Date(startsAt.getTime() + periodMs),
      source: "gateway",
      gatewayRef: providerRef,
      entitlementSnapshot: payment.entitlementSnapshot ?? Prisma.JsonNull,
    },
  });
  return { subscriptionId: created.id, startedAt: startsAt, expiresAt: new Date(startsAt.getTime() + periodMs) };
}

/**
 * The membership check behind BYTE CLUB gating (R5b Phase 3):
 * status "active" AND not past expiry. expiresAt NULL = lifetime.
 * Expiry is evaluated at read time — a past expiresAt locks the viewer
 * again with zero cron work. Returns the row (source/plan available to
 * /me + admin surfaces later) or null when locked.
 */
export async function findActiveSubscription(userId: string, clock: () => Date = () => new Date()) {
  const now = clock();
  // Resolve every due row in parallel (disjoint predicates: expired vs currently valid).
  // Expired queued periods must not remain scheduled ahead of a later period that grants access.
  await Promise.all([
    db.subscription.updateMany({
      where: { userId, status: "scheduled", startedAt: { lte: now }, expiresAt: { lte: now } },
      data: { status: "expired" },
    }),
    db.subscription.updateMany({
      where: {
        userId,
        status: "scheduled",
        startedAt: { lte: now },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      data: { status: "active" },
    }),
  ]);
  const active = await db.subscription.findMany({
    where: {
      userId,
      status: "active",
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    orderBy: [{ createdAt: "desc" }],
    include: {
      plan: { select: { accessLevel: true } },
      periods: {
        where: { startedAt: { lte: now }, expiresAt: { gt: now } },
        orderBy: [{ startedAt: "desc" }],
        take: 1,
        select: { entitlementSnapshot: true },
      },
    },
  });
  const rank = (level: string) => level === "pro" ? 2 : level === "club" ? 1 : 0;
  return active.sort((a, b) => rank(b.plan.accessLevel) - rank(a.plan.accessLevel))[0] ?? null;
}
