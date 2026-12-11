import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const state: {
    payment: Record<string, any> | null;
    subscriptions: Record<string, any>[];
    planLevels: Record<string, string>;
    events: Record<string, any>[];
    reservation: Record<string, any> | null;
    shopOrder: Record<string, any> | null;
    products: Record<string, { id: string; stockQuantity: number | null; reservedQuantity: number; inStock: boolean }>;
    variants: Record<string, { id: string; stockQuantity: number | null; reservedQuantity: number }>;
    fulfillments: Array<{ id: string; orderId: string; status: string }>;
  } = {
    payment: null,
    subscriptions: [],
    planLevels: {},
    events: [],
    reservation: null,
    shopOrder: null,
    products: {},
    variants: {},
    fulfillments: [],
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
    shopInventoryReservation: {
      findFirst: vi.fn(async () => state.reservation),
      updateMany: vi.fn(async () => ({ count: state.reservation ? 1 : 0 })),
    },
    shopOrder: {
      findUnique: vi.fn(async () => {
        if (!state.shopOrder) return null;
        return {
          ...state.shopOrder,
          items: (state.shopOrder.items as Array<Record<string, any>>).map((item) => ({
            ...item,
            product: item.productId ? state.products[item.productId] ?? null : null,
            variant: item.variantId ? state.variants[item.variantId] ?? null : null,
          })),
        };
      }),
      update: vi.fn(async ({ data }: { where: { id: string }; data: Record<string, unknown> }) => {
        if (state.shopOrder) Object.assign(state.shopOrder, data);
        return state.shopOrder;
      }),
    },
    shopOrderItem: {
      findMany: vi.fn(async () =>
        (state.shopOrder?.items as Array<{ productId: string | null }> | undefined)?.filter((i) => i.productId != null) ?? [],
      ),
    },
    shopCartItem: {
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    shopPartnerFulfillment: {
      updateMany: vi.fn(async ({ where, data }: { where: { orderId: string; status: string }; data: { status: string } }) => {
        let count = 0;
        for (const f of state.fulfillments) {
          if (f.orderId === where.orderId && f.status === where.status) {
            f.status = data.status;
            count += 1;
          }
        }
        return { count };
      }),
    },
    product: {
      findMany: vi.fn(async ({ where }: { where: { id: { in: string[] } } }) =>
        where.id.in.map((id) => state.products[id]).filter(Boolean),
      ),
      updateMany: vi.fn(async ({ where, data }: { where: Record<string, any>; data: Record<string, any> }) => {
        const row = state.products[where.id];
        if (!row) return { count: 0 };
        if (where.stockQuantity?.gte !== undefined && (row.stockQuantity == null || row.stockQuantity < where.stockQuantity.gte)) {
          return { count: 0 };
        }
        if (where.stockQuantity?.lte !== undefined && (row.stockQuantity == null || row.stockQuantity > where.stockQuantity.lte)) {
          return { count: 0 };
        }
        if (where.reservedQuantity?.gte !== undefined && row.reservedQuantity < where.reservedQuantity.gte) {
          return { count: 0 };
        }
        if (data.stockQuantity?.decrement && row.stockQuantity != null) row.stockQuantity -= data.stockQuantity.decrement;
        if (data.stockQuantity?.increment && row.stockQuantity != null) row.stockQuantity += data.stockQuantity.increment;
        if (data.reservedQuantity?.decrement) row.reservedQuantity -= data.reservedQuantity.decrement;
        if (data.inStock !== undefined) row.inStock = data.inStock;
        return { count: 1 };
      }),
    },
    productVariant: {
      findMany: vi.fn(async ({ where }: { where: { id: { in: string[] } } }) =>
        where.id.in.map((id) => state.variants[id]).filter(Boolean),
      ),
      updateMany: vi.fn(async ({ where, data }: { where: Record<string, any>; data: Record<string, any> }) => {
        const row = state.variants[where.id];
        if (!row) return { count: 0 };
        if (where.stockQuantity?.gte !== undefined && (row.stockQuantity == null || row.stockQuantity < where.stockQuantity.gte)) {
          return { count: 0 };
        }
        if (where.reservedQuantity?.gte !== undefined && row.reservedQuantity < where.reservedQuantity.gte) {
          return { count: 0 };
        }
        if (data.stockQuantity?.decrement && row.stockQuantity != null) row.stockQuantity -= data.stockQuantity.decrement;
        if (data.stockQuantity?.increment && row.stockQuantity != null) row.stockQuantity += data.stockQuantity.increment;
        if (data.reservedQuantity?.decrement) row.reservedQuantity -= data.reservedQuantity.decrement;
        return { count: 1 };
      }),
    },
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
  const notifyOrderPaidSms = vi.fn(async () => ({ ok: true as const, mode: "dev_simulated", phone: "+989123456789" }));
  return { state, tx, db, notifyOrderPaidSms };
});

vi.mock("@/lib/db", () => ({ db: h.db }));
vi.mock("@/lib/sms/transactional", () => ({
  notifyOrderPaidSms: h.notifyOrderPaidSms,
}));

import { newOrderRef, settlePaymentFromPending } from "./payments";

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
    h.state.reservation = null;
    h.state.shopOrder = null;
    h.state.products = {};
    h.state.variants = {};
    h.state.fulfillments = [];
  });

  it("activates a successful purchase after locking the user in a read-committed transaction", async () => {
    const result = await settlePaymentFromPending("BYTE-ORDER-1", { paid: true, providerRef: "receipt-1" });
    expect(result?.status).toBe("paid");
    expect(h.state.subscriptions).toHaveLength(1);
    expect(h.state.subscriptions[0].status).toBe("active");
    expect((h.state.subscriptions[0].expiresAt as Date).getTime() - (h.state.subscriptions[0].startedAt as Date).getTime()).toBe(30 * 86_400_000);
    expect(h.state.payment?.subscriptionId).toBe("subscription-1");
    expect(h.db.$transaction.mock.calls[0]?.[1]).toMatchObject({
      isolationLevel: "ReadCommitted",
      timeout: 15_000,
      maxWait: 10_000,
    });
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

  it("atomically decrements stock and confirms a late shop payment after reservation expiry when stock is available", async () => {
    h.state.payment = {
      ...payment("pending"),
      orderRef: "BYTE-SHOP-LATE-OK",
      planId: null,
      periodDays: null,
      shopOrderId: "shop-order-1",
    };
    h.state.products = {
      "prod-1": { id: "prod-1", stockQuantity: 2, reservedQuantity: 0, inStock: true },
      "prod-2": { id: "prod-2", stockQuantity: 10, reservedQuantity: 0, inStock: true },
    };
    h.state.variants = {
      "var-1": { id: "var-1", stockQuantity: 4, reservedQuantity: 1 },
    };
    h.state.shopOrder = {
      id: "shop-order-1",
      orderRef: "BYTE-SHOP-1",
      recipientPhone: "09123456789",
      totalAmountToman: BigInt(450_000),
      status: "AWAITING_PAYMENT",
      paymentStatus: "PENDING",
      deliveryNote: "زنگ طبقه دوم",
      items: [
        { productId: "prod-1", variantId: null, quantity: 2 },
        { productId: "prod-2", variantId: "var-1", quantity: 3 },
      ],
    };
    h.state.fulfillments = [{ id: "ful-1", orderId: "shop-order-1", status: "PENDING_PAYMENT" }];

    const result = await settlePaymentFromPending("BYTE-SHOP-LATE-OK", { paid: true, providerRef: "zp-ref-1" });

    expect(result?.status).toBe("paid");
    expect(h.state.products["prod-1"].stockQuantity).toBe(0);
    expect(h.state.products["prod-1"].inStock).toBe(false);
    expect(h.state.variants["var-1"].stockQuantity).toBe(1);
    expect(h.state.shopOrder.status).toBe("CONFIRMED");
    expect(h.state.shopOrder.paymentStatus).toBe("PAID");
    expect(h.state.fulfillments[0].status).toBe("PAID");
    expect(h.tx.shopCartItem.deleteMany).toHaveBeenCalledTimes(1);
    expect(h.notifyOrderPaidSms).toHaveBeenCalledTimes(1);
    expect(h.notifyOrderPaidSms).toHaveBeenCalledWith({
      recipientPhone: "09123456789",
      orderRef: "BYTE-SHOP-1",
      totalToman: "450000",
    });

    // Idempotent duplicate callback must NOT re-send buyer SMS
    h.notifyOrderPaidSms.mockClear();
    await settlePaymentFromPending("BYTE-SHOP-LATE-OK", { paid: true, providerRef: "zp-ref-1" });
    expect(h.notifyOrderPaidSms).not.toHaveBeenCalled();
  });

  it("flags a late shop payment for ops review without overselling or confirming when stock is insufficient", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    h.state.payment = {
      ...payment("pending"),
      orderRef: "BYTE-SHOP-LATE-OOS",
      planId: null,
      periodDays: null,
      shopOrderId: "shop-order-2",
    };
    h.state.products = {
      "prod-1": { id: "prod-1", stockQuantity: 5, reservedQuantity: 0, inStock: true },
      // stock=3 with reserved=2 leaves only 1 available, less than quantity 2
      "prod-2": { id: "prod-2", stockQuantity: 3, reservedQuantity: 2, inStock: true },
    };
    h.state.shopOrder = {
      id: "shop-order-2",
      status: "AWAITING_PAYMENT",
      paymentStatus: "PENDING",
      deliveryNote: "تماس قبل از ارسال",
      items: [
        { productId: "prod-1", variantId: null, quantity: 2 },
        { productId: "prod-2", variantId: null, quantity: 2 },
      ],
    };
    h.state.fulfillments = [{ id: "ful-2", orderId: "shop-order-2", status: "PENDING_PAYMENT" }];

    const result = await settlePaymentFromPending("BYTE-SHOP-LATE-OOS", { paid: true, providerRef: "zp-ref-2" });

    expect(result?.status).toBe("paid");
    expect(h.state.products["prod-1"].stockQuantity).toBe(5);
    expect(h.state.products["prod-2"].stockQuantity).toBe(3);
    expect(h.state.shopOrder.status).toBe("AWAITING_PAYMENT");
    expect(h.state.shopOrder.paymentStatus).toBe("PAID");
    expect(h.state.shopOrder.deliveryNote).toContain("تماس قبل از ارسال");
    expect(h.state.shopOrder.deliveryNote).toContain("[OPS_REVIEW:late_settlement_stock_insufficient]");
    expect(h.state.payment?.reconciliationError).toBe("late_settlement_stock_insufficient");
    expect(h.state.fulfillments[0].status).toBe("PENDING_PAYMENT");
    expect(h.tx.shopCartItem.deleteMany).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it("compensates earlier decrements if a later tracked item fails conditional updateMany on late settlement", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    h.state.payment = {
      ...payment("pending"),
      orderRef: "BYTE-SHOP-LATE-RACE",
      planId: null,
      periodDays: null,
      shopOrderId: "shop-order-3",
    };
    h.state.products = {
      "prod-a": { id: "prod-a", stockQuantity: 4, reservedQuantity: 0, inStock: true },
      "prod-b": { id: "prod-b", stockQuantity: 2, reservedQuantity: 0, inStock: true },
    };
    h.state.shopOrder = {
      id: "shop-order-3",
      status: "AWAITING_PAYMENT",
      paymentStatus: "PENDING",
      deliveryNote: null,
      items: [
        { productId: "prod-a", variantId: null, quantity: 2 },
        { productId: "prod-b", variantId: null, quantity: 2 },
      ],
    };
    h.state.fulfillments = [{ id: "ful-3", orderId: "shop-order-3", status: "PENDING_PAYMENT" }];
    // Simulate concurrent depletion of prod-b right at updateMany time
    const origUpdateMany = h.tx.product.updateMany.getMockImplementation()!;
    let prodCalls = 0;
    h.tx.product.updateMany.mockImplementation(async (args) => {
      prodCalls += 1;
      if (prodCalls === 2) return { count: 0 };
      return origUpdateMany(args);
    });

    await settlePaymentFromPending("BYTE-SHOP-LATE-RACE", { paid: true, providerRef: "zp-ref-3" });

    expect(h.state.products["prod-a"].stockQuantity).toBe(4);
    expect(h.state.products["prod-b"].stockQuantity).toBe(2);
    expect(h.state.shopOrder.status).toBe("AWAITING_PAYMENT");
    expect(h.state.shopOrder.paymentStatus).toBe("PAID");
    expect(h.state.shopOrder.deliveryNote).toBe("[OPS_REVIEW:late_settlement_stock_insufficient]");
    expect(h.state.payment?.reconciliationError).toBe("late_settlement_stock_insufficient");
    expect(h.state.fulfillments[0].status).toBe("PENDING_PAYMENT");
    h.tx.product.updateMany.mockImplementation(origUpdateMany);
    warnSpy.mockRestore();
  });
});

describe("newOrderRef", () => {
  it("generates cryptographically random uppercase order references without Math.random()", () => {
    const mathRandomSpy = vi.spyOn(Math, "random");
    const refs = new Set<string>();
    for (let i = 0; i < 100; i += 1) {
      const ref = newOrderRef();
      expect(ref).toMatch(/^BYTE-[0-9A-Z]+-[0-9A-F]{24}$/);
      expect(ref.length).toBeLessThanOrEqual(64);
      refs.add(ref);
    }
    expect(refs.size).toBe(100);
    expect(mathRandomSpy).not.toHaveBeenCalled();
    mathRandomSpy.mockRestore();
  });
});
