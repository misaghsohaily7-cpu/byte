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

export type PaymentStatus = "pending" | "paid" | "failed" | "cancelled";

/** OUR order reference — collision-safe, human-readable, uppercase. */
export function newOrderRef(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rnd = Math.floor(Math.random() * 0xfffff)
    .toString(36)
    .toUpperCase()
    .padStart(3, "0");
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
  createdAt: string;
}

export interface CheckoutPlanSnapshot {
  planId: string;
  planNameFa: string;
  planNameEn: string;
  planInterval: string;
  planAccessLevel: string;
  periodDays: number;
}

/** Narrow, owner-scoped payment history for the account dashboard. */
export interface MyPaymentHistoryRow {
  orderRef: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: string;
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
    createdAt: row.createdAt.toISOString(),
  };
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
    },
  });
  return toView(row);
}

/** Persist the gateway's checkout authority before redirecting the customer. */
export async function setPaymentGatewayRef(orderRef: string, gatewayRef: string): Promise<void> {
  await db.payment.updateMany({
    where: { orderRef, status: "pending" },
    data: { gatewayRef },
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
    },
  });
}

/** Fetch one payment by OUR reference. */
export async function getPaymentByOrderRef(
  orderRef: string,
): Promise<PaymentView | null> {
  const row = await db.payment.findUnique({ where: { orderRef } });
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
    },
  });

  return rows.map((row) => ({
    orderRef: row.orderRef,
    amount: row.amount,
    currency: row.currency,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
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
): Promise<PaymentView | null> {
  const status: PaymentStatus = result.paid
    ? "paid"
    : result.rawOutcome === "cancelled"
      ? "cancelled"
      : "failed";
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
      data: { status, providerRef: result.providerRef },
    });
    if (claimed.count !== 1 || !result.paid || !payment.planId || !payment.periodDays) return;

    const now = new Date();
    const periodMs = payment.periodDays * 86_400_000;
    const active = await tx.subscription.findFirst({
      where: {
        userId: payment.userId,
        status: "active",
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      orderBy: [{ createdAt: "desc" }],
    });
    const scheduled = await tx.subscription.findFirst({
      where: { userId: payment.userId, status: "scheduled" },
      orderBy: [{ expiresAt: "desc" }],
    });

    let subscriptionId: string;
    let isRenewal = false;
    if (active && active.expiresAt) {
      const activePlan = await tx.membershipPlan.findUnique({ where: { id: active.planId }, select: { accessLevel: true } });
      if (activePlan?.accessLevel === payment.planAccessLevel) {
        isRenewal = true;
        const previousExpiry = active.expiresAt;
        const base = previousExpiry.getTime() > now.getTime() ? previousExpiry : now;
        const newExpiry = new Date(base.getTime() + periodMs);
        await tx.subscription.update({
          where: { id: active.id },
          data: { planId: payment.planId, expiresAt: newExpiry, source: "gateway", gatewayRef: result.providerRef },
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
        }
      } else {
        subscriptionId = await scheduleTierChange(tx, payment, active.expiresAt, scheduled, periodMs, result.providerRef);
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
        },
      });
      subscriptionId = created.id;
    } else if (scheduled) {
      const startAt = scheduled.expiresAt && scheduled.expiresAt > now ? scheduled.expiresAt : now;
      subscriptionId = await scheduleTierChange(tx, payment, startAt, scheduled, periodMs, result.providerRef);
    } else {
      const created = await tx.subscription.create({
        data: {
          userId: payment.userId,
          planId: payment.planId,
          status: "active",
          startedAt: now,
          expiresAt: new Date(now.getTime() + periodMs),
          source: "gateway",
          gatewayRef: result.providerRef,
        },
      });
      subscriptionId = created.id;
    }
    await tx.payment.update({ where: { orderRef }, data: { subscriptionId } });
    await tx.clubEvent.create({
      data: { userId: payment.userId, event: "payment_paid", tier: payment.planAccessLevel, planId: payment.planId },
    });
    if (isRenewal) {
      await tx.clubEvent.create({
        data: { userId: payment.userId, event: "renewal", tier: payment.planAccessLevel, planId: payment.planId },
      });
    }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  return getPaymentByOrderRef(orderRef);
}

async function scheduleTierChange(
  tx: Prisma.TransactionClient,
  payment: { userId: string; planId: string | null; planAccessLevel: string | null; planNameFa: string | null; planNameEn: string | null },
  startsAt: Date,
  previous: { id: string; planId: string; startedAt: Date; expiresAt: Date | null } | null,
  periodMs: number,
  providerRef: string | null,
): Promise<string> {
  const target = await tx.membershipPlan.findUnique({ where: { id: payment.planId! }, select: { accessLevel: true } });
  if (previous?.expiresAt) {
    const previousPlan = await tx.membershipPlan.findUnique({ where: { id: previous.planId }, select: { accessLevel: true } });
    if (previousPlan?.accessLevel === target?.accessLevel) {
      const nextStart = previous.expiresAt > startsAt ? previous.expiresAt : startsAt;
      const nextExpiry = new Date(nextStart.getTime() + periodMs);
      await tx.subscription.update({
        where: { id: previous.id },
        data: { planId: payment.planId!, startedAt: nextStart, expiresAt: nextExpiry, gatewayRef: providerRef },
      });
      return previous.id;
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
    },
  });
  return created.id;
}

/**
 * The membership check behind BYTE CLUB gating (R5b Phase 3):
 * status "active" AND not past expiry. expiresAt NULL = lifetime.
 * Expiry is evaluated at read time — a past expiresAt locks the viewer
 * again with zero cron work. Returns the row (source/plan available to
 * /me + admin surfaces later) or null when locked.
 */
export async function findActiveSubscription(userId: string) {
  const now = new Date();
  // Resolve every due row. Expired queued periods must not remain scheduled
  // ahead of a later period that currently grants access.
  await db.subscription.updateMany({
    where: { userId, status: "scheduled", startedAt: { lte: now }, expiresAt: { lte: now } },
    data: { status: "expired" },
  });
  await db.subscription.updateMany({
    where: {
      userId,
      status: "scheduled",
      startedAt: { lte: now },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    data: { status: "active" },
  });
  const active = await db.subscription.findMany({
    where: {
      userId,
      status: "active",
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    orderBy: [{ createdAt: "desc" }],
    include: { plan: { select: { accessLevel: true } } },
  });
  const rank = (level: string) => level === "pro" ? 2 : level === "club" ? 1 : 0;
  return active.sort((a, b) => rank(b.plan.accessLevel) - rank(a.plan.accessLevel))[0] ?? null;
}
