import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const rows: Array<Record<string, any>> = [];
  const db = {
    subscription: {
      updateMany: vi.fn(async ({ where, data }: { where: { userId: string; status: string; startedAt: { lte: Date }; expiresAt?: { lte?: Date }; OR?: Array<{ expiresAt: null } | { expiresAt: { gt: Date } }> }; data: Record<string, unknown> }) => {
        let count = 0;
        for (const row of rows) {
          const expired = where.expiresAt?.lte ? row.expiresAt !== null && row.expiresAt <= where.expiresAt.lte : true;
          const currentlyValid = !where.OR || where.OR.some(({ expiresAt }) =>
            expiresAt === null ? row.expiresAt === null : row.expiresAt > expiresAt.gt,
          );
          if (row.userId === where.userId && row.status === where.status && row.startedAt <= where.startedAt.lte && expired && currentlyValid) {
            Object.assign(row, data);
            count += 1;
          }
        }
        return { count };
      }),
      findMany: vi.fn(async ({ where }: { where: { userId: string; status: string; OR: Array<{ expiresAt: null } | { expiresAt: { gt: Date } }> } }) => rows
        .filter((row) => row.userId === where.userId && row.status === where.status && (row.expiresAt === null || row.expiresAt > new Date()))
        .map((row) => ({ ...row, plan: { accessLevel: row.accessLevel } }))),
    },
  };
  return { rows, db };
});

vi.mock("@/lib/db", () => ({ db: h.db }));

import { findActiveSubscription } from "./payments";

describe("findActiveSubscription scheduled periods", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.rows.length = 0;
  });

  it("promotes all elapsed periods so the currently valid queued period is not stranded", async () => {
    const now = Date.now();
    h.rows.push(
      { id: "elapsed", userId: "user-1", planId: "club", accessLevel: "club", status: "scheduled", startedAt: new Date(now - 60 * 86_400_000), expiresAt: new Date(now - 30 * 86_400_000) },
      { id: "current", userId: "user-1", planId: "pro", accessLevel: "pro", status: "scheduled", startedAt: new Date(now - 30 * 86_400_000), expiresAt: new Date(now + 30 * 86_400_000) },
      { id: "future", userId: "user-1", planId: "club", accessLevel: "club", status: "scheduled", startedAt: new Date(now + 30 * 86_400_000), expiresAt: new Date(now + 60 * 86_400_000) },
    );

    const active = await findActiveSubscription("user-1");

    expect(active?.id).toBe("current");
    expect(h.rows.map((row) => row.status)).toEqual(["expired", "active", "scheduled"]);
    expect(h.db.subscription.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: "user-1", status: "scheduled" }),
      data: { status: "active" },
    }));
  });
});
