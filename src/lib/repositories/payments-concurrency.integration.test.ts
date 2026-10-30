import { afterAll, beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import {
  claimPaymentReconciliation,
  finishPaymentReconciliation,
  findActiveSubscription,
  getPaymentByOrderRef,
  listMyPayments,
  listDuePaymentReconciliations,
  settlePaymentFromPending,
} from "./payments";

const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const email = `bw034_${suffix}@byte.test`;
const username = `bw034_${suffix}`;
const clubSlug = `bw034-club-${suffix}`;
const proSlug = `bw034-pro-${suffix}`;
let userId = "";
let clubPlanId = "";
let proPlanId = "";
const orderRefs: string[] = [];

beforeAll(async () => {
  const user = await db.user.create({
    data: { email, username, passwordHash: await bcrypt.hash("test-only-password", 4), name: "Payment concurrency test" },
  });
  userId = user.id;
  const [club, pro] = await Promise.all([
    db.membershipPlan.create({ data: { slug: clubSlug, nameFa: "کلاب تست", nameEn: "Test Club", priceAmount: 149_000, currency: "IRT", interval: "monthly", accessLevel: "club", featuresFa: [], featuresEn: [] } }),
    db.membershipPlan.create({ data: { slug: proSlug, nameFa: "حرفه‌ای تست", nameEn: "Test Pro", priceAmount: 399_000, currency: "IRT", interval: "monthly", accessLevel: "pro", featuresFa: [], featuresEn: [] } }),
  ]);
  clubPlanId = club.id;
  proPlanId = pro.id;
});

afterAll(async () => {
  if (orderRefs.length) await db.payment.deleteMany({ where: { orderRef: { in: orderRefs } } });
  if (userId) await db.subscription.deleteMany({ where: { userId } });
  if (clubPlanId) await db.membershipPlan.deleteMany({ where: { id: { in: [clubPlanId, proPlanId] } } });
  if (userId) await db.user.deleteMany({ where: { id: userId } });
});

async function pendingPayment(orderRef: string, planId = clubPlanId, level = "club") {
  orderRefs.push(orderRef);
  return db.payment.create({
    data: {
      userId,
      planId,
      planNameFa: level === "club" ? "کلاب تست" : "حرفه‌ای تست",
      planNameEn: level === "club" ? "Test Club" : "Test Pro",
      planInterval: "monthly",
      planAccessLevel: level,
      periodDays: 30,
      orderRef,
      amount: level === "club" ? 149_000 : 399_000,
      currency: "IRT",
      provider: "mock",
      gatewayRef: `authority-${orderRef}`,
    },
  });
}

describe("membership payment settlement on isolated PostgreSQL", () => {
  it("serializes two separate paid checkouts for one user into consecutive renewals", async () => {
    const firstRef = `BYTE-BW034-A-${suffix}`;
    const secondRef = `BYTE-BW034-B-${suffix}`;
    const now = new Date("2026-10-30T09:00:00.000Z");
    await Promise.all([pendingPayment(firstRef), pendingPayment(secondRef)]);
    await db.membershipPlan.update({ where: { id: clubPlanId }, data: { priceAmount: 199_000, nameFa: "نام آینده" } });

    const results = await Promise.all([
      settlePaymentFromPending(firstRef, { paid: true, providerRef: `receipt-${firstRef}` }, () => now),
      settlePaymentFromPending(secondRef, { paid: true, providerRef: `receipt-${secondRef}` }, () => now),
    ]);

    expect(results.map((row) => row?.status)).toEqual(["paid", "paid"]);
    const subscription = await db.subscription.findFirstOrThrow({ where: { userId, planId: clubPlanId, status: "active" } });
    expect(subscription.startedAt.getTime()).toBe(now.getTime());
    expect(subscription.expiresAt!.getTime() - subscription.startedAt.getTime()).toBe(60 * 86_400_000);
    const rows = await db.payment.findMany({ where: { orderRef: { in: [firstRef, secondRef] } } });
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.status === "paid" && row.subscriptionId === subscription.id)).toBe(true);
    const periods = await db.membershipPeriod.findMany({ where: { paymentId: { in: rows.map((row) => row.id) } }, orderBy: { startedAt: "asc" } });
    expect(periods).toHaveLength(2);
    expect(periods.map((period) => period.expiresAt.getTime() - period.startedAt.getTime())).toEqual([30, 30].map((days) => days * 86_400_000));
    expect(periods.every((period) => period.amount === 149_000 && period.currency === "IRT" && period.planId === clubPlanId && period.planNameFa === "کلاب تست")).toBe(true);
    expect(periods[0].expiresAt.getTime()).toBe(periods[1].startedAt.getTime());
    await db.membershipPlan.update({ where: { id: clubPlanId }, data: { priceAmount: 149_000, nameFa: "کلاب تست" } });
    const history = await listMyPayments(userId);
    const receipt = await getPaymentByOrderRef(firstRef);
    expect(history).toHaveLength(2);
    expect(history.some((entry) => entry.planNameFa === "کلاب تست" && entry.membershipPeriod?.startedAt === now.toISOString())).toBe(true);
    expect(periods.map((period) => period.startedAt.toISOString())).toContain(receipt?.membershipPeriod?.startedAt);
    expect(await db.clubEvent.count({ where: { userId, event: "payment_paid" } })).toBe(2);
    expect(await db.clubEvent.count({ where: { userId, event: "renewal" } })).toBe(1);
  });

  it("settles a duplicated callback exactly once and never replaces the original receipt", async () => {
    const ref = `BYTE-BW034-DUP-${suffix}`;
    await pendingPayment(ref, proPlanId, "pro");
    const outcomes = await Promise.all([
      settlePaymentFromPending(ref, { paid: true, providerRef: "first-receipt" }),
      settlePaymentFromPending(ref, { paid: true, providerRef: "duplicate-receipt" }),
    ]);
    expect(outcomes.every((row) => row?.status === "paid")).toBe(true);
    const payment = await db.payment.findUniqueOrThrow({ where: { orderRef: ref } });
    expect(["first-receipt", "duplicate-receipt"]).toContain(payment.providerRef);
    expect(await db.subscription.count({ where: { userId, planId: proPlanId } })).toBe(1);
    expect(await db.membershipPeriod.count({ where: { paymentId: payment.id } })).toBe(1);
    expect(await db.clubEvent.count({ where: { userId, event: "payment_paid", planId: proPlanId } })).toBe(1);
    await settlePaymentFromPending(ref, { paid: true, providerRef: "late-receipt-must-not-replace" });
    expect((await db.payment.findUniqueOrThrow({ where: { id: payment.id } })).providerRef).toBe(payment.providerRef);
  });

  it("keeps the current tier through its end and records the next tier as a future period", async () => {
    await db.membershipPeriod.deleteMany({ where: { userId } });
    await db.payment.deleteMany({ where: { userId } });
    await db.subscription.deleteMany({ where: { userId } });
    await db.clubEvent.deleteMany({ where: { userId } });
    const activeRef = `BYTE-BW033-CLUB-${suffix}`;
    const changeRef = `BYTE-BW033-PRO-${suffix}`;
    const renewalRef = `BYTE-BW033-RENEW-${suffix}`;
    const now = new Date("2026-10-30T09:00:00.000Z");
    await pendingPayment(activeRef);
    await settlePaymentFromPending(activeRef, { paid: true, providerRef: "club-receipt" }, () => now);
    const current = await db.subscription.findFirstOrThrow({ where: { userId, status: "active", planId: clubPlanId } });

    await pendingPayment(changeRef, proPlanId, "pro");
    await settlePaymentFromPending(changeRef, { paid: true, providerRef: "pro-receipt" }, () => now);

    const originalFuture = await db.subscription.findFirstOrThrow({ where: { userId, status: "scheduled", planId: proPlanId } });
    const originalPeriod = await db.membershipPeriod.findUniqueOrThrow({ where: { paymentId: (await db.payment.findUniqueOrThrow({ where: { orderRef: changeRef } })).id } });
    expect(originalFuture.startedAt.getTime()).toBe(current.expiresAt!.getTime());
    expect(originalPeriod.startedAt.getTime()).toBe(originalFuture.startedAt.getTime());
    expect(originalPeriod.expiresAt.getTime()).toBe(originalFuture.expiresAt!.getTime());

    await pendingPayment(renewalRef);
    await settlePaymentFromPending(renewalRef, { paid: true, providerRef: "club-renewal-receipt" }, () => now);
    const extendedCurrent = await db.subscription.findUniqueOrThrow({ where: { id: current.id } });
    const future = await db.subscription.findUniqueOrThrow({ where: { id: originalFuture.id } });
    const period = await db.membershipPeriod.findUniqueOrThrow({ where: { id: originalPeriod.id } });
    expect(extendedCurrent.expiresAt!.getTime()).toBe(originalFuture.startedAt.getTime() + 30 * 86_400_000);
    expect(future.startedAt.getTime()).toBe(extendedCurrent.expiresAt!.getTime());
    expect(period.startedAt.getTime()).toBe(future.startedAt.getTime());
    expect(period.expiresAt.getTime()).toBe(future.expiresAt!.getTime());
    const adjustments = await db.membershipPeriodAdjustment.findMany({ where: { membershipPeriodId: period.id } });
    expect(adjustments).toHaveLength(1);
    expect(adjustments[0]).toMatchObject({
      previousStartedAt: originalPeriod.startedAt,
      previousExpiresAt: originalPeriod.expiresAt,
      nextStartedAt: period.startedAt,
      nextExpiresAt: period.expiresAt,
      reason: "earlier_term_renewal",
    });
    expect(await db.subscription.count({ where: { userId, status: "active", planId: clubPlanId } })).toBe(1);
  });

  it("starts a new paid term exactly at an expired subscription boundary", async () => {
    await db.membershipPeriod.deleteMany({ where: { userId } });
    await db.payment.deleteMany({ where: { userId } });
    await db.subscription.deleteMany({ where: { userId } });
    await db.clubEvent.deleteMany({ where: { userId } });
    const now = new Date("2026-10-30T09:00:00.000Z");
    await db.subscription.create({ data: { userId, planId: clubPlanId, status: "active", source: "gateway", startedAt: new Date(now.getTime() - 30 * 86_400_000), expiresAt: now } });
    const ref = `BYTE-BW033-BOUNDARY-${suffix}`;
    await pendingPayment(ref);

    await settlePaymentFromPending(ref, { paid: true, providerRef: "boundary-receipt" }, () => now);

    const payment = await db.payment.findUniqueOrThrow({ where: { orderRef: ref } });
    const active = await db.subscription.findUniqueOrThrow({ where: { id: payment.subscriptionId! } });
    expect(active.startedAt.getTime()).toBe(now.getTime());
    expect(active.expiresAt!.getTime()).toBe(now.getTime() + 30 * 86_400_000);
    expect((await findActiveSubscription(userId, () => now))?.id).toBe(active.id);
  });

  it("stores a retry schedule and permits only one active reconciliation lease", async () => {
    await db.membershipPeriod.deleteMany({ where: { userId } });
    await db.payment.deleteMany({ where: { userId } });
    await db.subscription.deleteMany({ where: { userId } });
    await db.clubEvent.deleteMany({ where: { userId } });
    const ref = `BYTE-BW038-RETRY-${suffix}`;
    await pendingPayment(ref);
    await db.payment.update({ where: { orderRef: ref }, data: { gatewayRef: "test-authority" } });
    const now = new Date("2026-10-30T09:00:00.000Z");

    const claim = await claimPaymentReconciliation(ref, { now });
    expect(claim).not.toBeNull();
    expect(await claimPaymentReconciliation(ref, { now })).toBeNull();
    await finishPaymentReconciliation(ref, claim!.token, { error: "provider_unavailable", now });

    const row = await db.payment.findUniqueOrThrow({ where: { orderRef: ref } });
    expect(row.reconciliationAttempts).toBe(1);
    expect(row.reconciliationError).toBe("provider_unavailable");
    expect(row.reconciliationNextAttemptAt?.getTime()).toBe(now.getTime() + 30_000);
    expect(row.reconciliationLeaseToken).toBeNull();
    expect(await listDuePaymentReconciliations(now)).not.toContain(ref);
    expect(await listDuePaymentReconciliations(new Date(now.getTime() + 30_000))).toContain(ref);
    const retryClaim = await claimPaymentReconciliation(ref, { now: new Date(now.getTime() + 30_000) });
    expect(retryClaim).not.toBeNull();
  });

  it("rolls back payment and access changes if the immutable period write fails", async () => {
    await db.membershipPeriod.deleteMany({ where: { userId } });
    await db.payment.deleteMany({ where: { userId } });
    await db.subscription.deleteMany({ where: { userId } });
    await db.clubEvent.deleteMany({ where: { userId } });
    const ref = `BYTE-BW034-ROLLBACK-${suffix}`;
    const payment = await pendingPayment(ref);
    const start = new Date();
    await db.membershipPeriod.create({
      data: {
        userId,
        paymentId: payment.id,
        planId: clubPlanId,
        planNameFa: "test sentinel",
        planNameEn: "test sentinel",
        planInterval: "monthly",
        accessLevel: "club",
        periodDays: 30,
        amount: 1,
        currency: "IRT",
        startedAt: start,
        expiresAt: new Date(start.getTime() + 30 * 86_400_000),
      },
    });

    await expect(settlePaymentFromPending(ref, { paid: true, providerRef: "rollback-test" })).rejects.toMatchObject({ code: "P2002" });
    const after = await db.payment.findUniqueOrThrow({ where: { orderRef: ref } });
    expect(after.status).toBe("pending");
    expect(after.subscriptionId).toBeNull();
    expect(await db.subscription.count({ where: { userId } })).toBe(0);
    expect(await db.clubEvent.count({ where: { userId } })).toBe(0);
  });

  it("does not extend an expired term and preserves an existing lifetime grant", async () => {
    await db.membershipPeriod.deleteMany({ where: { userId } });
    await db.payment.deleteMany({ where: { userId } });
    await db.subscription.deleteMany({ where: { userId } });
    await db.clubEvent.deleteMany({ where: { userId } });
    const now = new Date("2026-10-30T09:00:00.000Z");
    const oldLifetime = await db.subscription.create({ data: { userId, planId: clubPlanId, status: "active", source: "manual", startedAt: new Date(now.getTime() - 365 * 86_400_000), expiresAt: null } });
    const expired = await db.subscription.create({ data: { userId, planId: clubPlanId, status: "active", source: "gateway", startedAt: new Date(now.getTime() - 60 * 86_400_000), expiresAt: new Date(now.getTime() - 1) } });
    const ref = `BYTE-BW033-LEGACY-${suffix}`;
    await pendingPayment(ref);
    await settlePaymentFromPending(ref, { paid: true, providerRef: "fresh-receipt" }, () => now);

    const rows = await db.subscription.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
    expect(rows.find((row) => row.id === oldLifetime.id)?.expiresAt).toBeNull();
    expect(rows.find((row) => row.id === expired.id)?.expiresAt?.getTime()).toBeLessThan(now.getTime());
    expect(rows.filter((row) => row.status === "active" && (row.expiresAt === null || row.expiresAt > now))).toHaveLength(2);
    const effective = await findActiveSubscription(userId, () => now);
    expect(effective?.id).not.toBe(expired.id);
    expect(await db.membershipPeriod.count({ where: { payment: { orderRef: ref } } })).toBe(1);
  });
});
