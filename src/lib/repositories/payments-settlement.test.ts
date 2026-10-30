import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const state: { payment: Record<string, any> | null; subscriptions: Record<string, any>[]; planLevels: Record<string, string>; events: Record<string, any>[] } = {
    payment: null,
    subscriptions: [],
    planLevels: {},
    events: [],
  };
  const tx = {
    payment: {
      findUnique: vi.fn(async () => state.payment),
      updateMany: vi.fn(async ({ where, data }: { where: { orderRef: string; status: string }; data: Record<string, unknown> }) => {
        if (!state.payment || state.payment.orderRef !== where.orderRef || state.payment.status !== where.status) return { count: 0 };
        Object.assign(state.payment, data);
        return { count: 1 };
      }),
      update: vi.fn(async ({ data }: { where: { orderRef: string }; data: Record<string, unknown> }) => {
        if (!state.payment) return null;
        Object.assign(state.payment, data);
        return state.payment;
      }),
    },
    $queryRaw: vi.fn(async () => []),
    subscription: {
      findFirst: vi.fn(async ({ where }: { where: { userId: string; status: string } }) => {
        const rows = state.subscriptions.filter((row) => row.userId === where.userId && row.status === where.status);
        return where.status === "scheduled" ? rows.sort((a, b) => (b.expiresAt?.getTime() ?? 0) - (a.expiresAt?.getTime() ?? 0))[0] ?? null : rows.find((row) => row.expiresAt === null || row.expiresAt > new Date()) ?? null;
      }),
      findMany: vi.fn(async ({ where }: { where: { userId: string; status: string; startedAt?: { gte?: Date } } }) => state.subscriptions
        .filter((row) => row.userId === where.userId && row.status === where.status && (!where.startedAt?.gte || row.startedAt >= where.startedAt.gte))
        .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime())),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = state.subscriptions.find((item) => item.id === where.id)!;
        Object.assign(row, data);
        return row;
      }),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: `subscription-${state.subscriptions.length + 1}`, createdAt: new Date(), ...data };
        state.subscriptions.push(row);
        return row;
      }),
    },
    membershipPlan: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => ({ accessLevel: state.planLevels[where.id] ?? "club" })),
    },
    membershipPeriod: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => data),
      findMany: vi.fn(async () => []),
      update: vi.fn(async ({ data }: { where: { id: string }; data: Record<string, unknown> }) => data),
    },
    membershipPeriodAdjustment: { create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => data) },
    clubEvent: { create: vi.fn(async ({ data }: { data: Record<string, any> }) => { state.events.push(data); return data; }) },
  };
  const db = {
    $transaction: vi.fn(async (callback: (value: typeof tx) => Promise<unknown>, _options?: unknown) => callback(tx)),
    payment: { findUnique: vi.fn(async () => state.payment) },
  };
  return { state, tx, db };
});

vi.mock("@/lib/db", () => ({ db: h.db }));

import { settlePaymentFromPending } from "./payments";

function payment(status = "pending", accessLevel = "club") {
  return {
    orderRef: "BYTE-ORDER-1",
    userId: "user-1",
    amount: 149_000,
    currency: "IRT",
    status,
    provider: "mock",
    providerRef: null as string | null,
    planId: accessLevel === "pro" ? "pro-monthly" : "club-monthly",
    planAccessLevel: accessLevel,
    planNameFa: "پلن",
    planNameEn: "Plan",
    planInterval: "monthly",
    periodDays: 30,
    subscriptionId: null as string | null,
    createdAt: new Date("2026-10-24T08:00:00Z"),
  };
}

function subscription(input: Partial<Record<string, any>> = {}) {
  return {
    id: "existing-1",
    userId: "user-1",
    planId: "club-monthly",
    status: "active",
    startedAt: new Date("2026-10-01T00:00:00Z"),
    expiresAt: new Date(Date.now() + 5 * 86_400_000),
    source: "gateway",
    gatewayRef: null,
    createdAt: new Date("2026-10-01T00:00:00Z"),
    ...input,
  };
}

describe("settlePaymentFromPending", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.state.payment = payment();
    h.state.subscriptions = [];
    h.state.planLevels = { "club-monthly": "club", "pro-monthly": "pro" };
    h.state.events = [];
  });

  it("activates a successful purchase after locking the user in a read-committed transaction", async () => {
    const result = await settlePaymentFromPending("BYTE-ORDER-1", { paid: true, providerRef: "receipt-1" });
    expect(result?.status).toBe("paid");
    expect(h.state.subscriptions).toHaveLength(1);
    expect(h.state.subscriptions[0].status).toBe("active");
    expect((h.state.subscriptions[0].expiresAt as Date).getTime() - (h.state.subscriptions[0].startedAt as Date).getTime()).toBe(30 * 86_400_000);
    expect(h.state.payment?.subscriptionId).toBe("subscription-1");
    expect(h.db.$transaction.mock.calls[0]?.[1]).toMatchObject({ isolationLevel: "ReadCommitted" });
    expect(h.tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(h.tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      h.tx.subscription.findFirst.mock.invocationCallOrder[0],
    );
  });

  it("records cancelled and failed outcomes without creating access", async () => {
    const cancelled = await settlePaymentFromPending("BYTE-ORDER-1", { paid: false, providerRef: "authority-1", rawOutcome: "cancelled" });
    expect(cancelled?.status).toBe("cancelled");
    expect(h.state.subscriptions).toHaveLength(0);

    h.state.payment = payment();
    const failed = await settlePaymentFromPending("BYTE-ORDER-1", { paid: false, providerRef: null });
    expect(failed?.status).toBe("failed");
    expect(h.state.subscriptions).toHaveLength(0);
  });

  it("leaves a terminal payment unchanged on duplicate callback", async () => {
    h.state.payment = payment("paid");
    h.state.payment.providerRef = "original-receipt";
    const result = await settlePaymentFromPending("BYTE-ORDER-1", { paid: true, providerRef: "duplicate-receipt" });
    expect(result?.providerRef).toBe("original-receipt");
    expect(h.state.subscriptions).toHaveLength(0);
  });

  it("stacks same-tier renewal after the current expiry", async () => {
    const active = subscription();
    h.state.subscriptions = [active];
    const oldExpiry = active.expiresAt!.getTime();
    await settlePaymentFromPending("BYTE-ORDER-1", { paid: true, providerRef: "renewal-ref" });
    expect(active.expiresAt!.getTime()).toBe(oldExpiry + 30 * 86_400_000);
    expect(h.state.subscriptions).toHaveLength(1);
    expect(h.state.events.map((event) => event.event)).toContain("renewal");
  });

  it("shifts every queued period when renewing before a multi-tier schedule begins", async () => {
    const activeExpiry = new Date(Date.now() + 5 * 86_400_000);
    const firstExpiry = new Date(activeExpiry.getTime() + 30 * 86_400_000);
    const active = subscription({ expiresAt: activeExpiry });
    const firstFuture = subscription({
      id: "scheduled-pro-1",
      status: "scheduled",
      planId: "pro-monthly",
      startedAt: activeExpiry,
      expiresAt: firstExpiry,
    });
    const secondFuture = subscription({
      id: "scheduled-club-2",
      status: "scheduled",
      planId: "club-monthly",
      startedAt: firstExpiry,
      expiresAt: new Date(firstExpiry.getTime() + 30 * 86_400_000),
    });
    h.state.subscriptions = [active, firstFuture, secondFuture];

    await settlePaymentFromPending("BYTE-ORDER-1", { paid: true, providerRef: "renewal-ref" });

    const shift = 30 * 86_400_000;
    expect(active.expiresAt!.getTime()).toBe(activeExpiry.getTime() + shift);
    expect(firstFuture.startedAt.getTime()).toBe(activeExpiry.getTime() + shift);
    expect(firstFuture.expiresAt!.getTime()).toBe(firstExpiry.getTime() + shift);
    expect(secondFuture.startedAt.getTime()).toBe(firstExpiry.getTime() + shift);
    expect(secondFuture.expiresAt!.getTime()).toBe(firstExpiry.getTime() + 2 * shift);
  });

  it("schedules a tier change for the end of the active term", async () => {
    const active = subscription();
    h.state.subscriptions = [active];
    h.state.payment = payment("pending", "pro");
    const activeExpiry = active.expiresAt!.getTime();
    await settlePaymentFromPending("BYTE-ORDER-1", { paid: true, providerRef: "pro-ref" });
    expect(h.state.subscriptions).toHaveLength(2);
    expect(h.state.subscriptions[0].expiresAt!.getTime()).toBe(activeExpiry);
    expect(h.state.subscriptions[1].status).toBe("scheduled");
    expect(h.state.subscriptions[1].startedAt.getTime()).toBe(activeExpiry);
  });

  it("keeps lifetime access while starting a separate timed membership", async () => {
    h.state.subscriptions = [subscription({ expiresAt: null })];
    h.state.payment = payment("pending", "pro");
    await settlePaymentFromPending("BYTE-ORDER-1", { paid: true, providerRef: "pro-ref" });
    expect(h.state.subscriptions).toHaveLength(2);
    expect(h.state.subscriptions[0].expiresAt).toBeNull();
    expect(h.state.subscriptions[1].status).toBe("active");
    expect(h.state.subscriptions[1].planId).toBe("pro-monthly");
  });
});
