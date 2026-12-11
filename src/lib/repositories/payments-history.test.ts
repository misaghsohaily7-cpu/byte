import { beforeEach, describe, expect, it, vi } from "vitest";

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock("@/lib/db", () => ({ db: { payment: { findMany } } }));

import { listMyPayments } from "./payments";

describe("account payment history", () => {
  beforeEach(() => findMany.mockReset());

  it("returns only the caller's safe receipt fields, newest first", async () => {
    findMany.mockResolvedValue([
      {
        orderRef: "BYTE-NEWEST-123",
        amount: 12000,
        currency: "IRR",
        status: "paid",
        createdAt: new Date("2026-10-20T10:00:00.000Z"),
        userId: "private-user-id",
        providerRef: "private-provider-ref",
      },
    ]);

    await expect(listMyPayments("owner-1")).resolves.toEqual([
      {
        orderRef: "BYTE-NEWEST-123",
        amount: 12000,
        currency: "IRR",
        status: "paid",
        createdAt: "2026-10-20T10:00:00.000Z",
        planNameFa: undefined,
        planNameEn: undefined,
        membershipPeriod: null,
      },
    ]);
    expect(findMany).toHaveBeenCalledWith({
      where: { userId: "owner-1" },
      orderBy: { createdAt: "desc" },
      take: 50,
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
  });

  it("caps the requested page size", async () => {
    findMany.mockResolvedValue([]);
    await listMyPayments("owner-1", 500);
    expect(findMany.mock.calls[0][0].take).toBe(100);
  });
});
