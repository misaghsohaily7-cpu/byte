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
  createdAt: string;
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
    createdAt: row.createdAt.toISOString(),
  };
}

/** Create the pending row (lifecycle step 1). Provider recorded per row. */
export async function createPendingPayment(input: {
  userId: string;
  amount: number;
  currency: string;
  provider: string;
}): Promise<PaymentView> {
  const row = await db.payment.create({
    data: {
      userId: input.userId,
      orderRef: newOrderRef(),
      amount: input.amount,
      currency: input.currency,
      status: "pending",
      provider: input.provider,
    },
  });
  return toView(row);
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
  await db.payment.updateMany({
    where: { orderRef, status: "pending" },
    data: { status, providerRef: result.providerRef },
  });
  return getPaymentByOrderRef(orderRef);
}

/**
 * The membership check behind BYTE CLUB gating (R5b Phase 3):
 * status "active" AND not past expiry. expiresAt NULL = lifetime.
 * Expiry is evaluated at read time — a past expiresAt locks the viewer
 * again with zero cron work. Returns the row (source/plan available to
 * /me + admin surfaces later) or null when locked.
 */
export async function findActiveSubscription(userId: string) {
  return db.subscription.findFirst({
    where: {
      userId,
      status: "active",
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    orderBy: [{ createdAt: "desc" }],
  });
}
