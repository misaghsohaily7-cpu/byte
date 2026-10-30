import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  requireLiveMe: vi.fn(),
  listMyPayments: vi.fn(),
}));

vi.mock("@/lib/me-guard", () => ({ requireLiveMe: harness.requireLiveMe }));
vi.mock("@/lib/repositories/payments", () => ({ listMyPayments: harness.listMyPayments }));
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }));

import { GET } from "./route";

describe("GET /api/me/payments", () => {
  beforeEach(() => {
    harness.requireLiveMe.mockReset();
    harness.listMyPayments.mockReset();
  });

  it("requires a live signed-in account", async () => {
    harness.requireLiveMe.mockResolvedValue({
      ok: false,
      res: Response.json({ error: "unauthorized" }, { status: 401 }),
    });

    const response = await GET();

    expect(response.status).toBe(401);
    expect(harness.listMyPayments).not.toHaveBeenCalled();
  });

  it("returns only the authenticated user's payment history without caching", async () => {
    harness.requireLiveMe.mockResolvedValue({ ok: true, userId: "account-7", sver: 2 });
    harness.listMyPayments.mockResolvedValue([
      { orderRef: "BYTE-ACCOUNT-7", amount: 25000, currency: "IRR", status: "paid", createdAt: "2026-10-21T10:00:00.000Z", planNameFa: "کلاب", planNameEn: "Club", membershipPeriod: { startedAt: "2026-10-21T10:00:00.000Z", expiresAt: "2026-11-20T10:00:00.000Z" } },
    ]);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(harness.listMyPayments).toHaveBeenCalledWith("account-7");
    expect(await response.json()).toEqual({
      payments: [
        { orderRef: "BYTE-ACCOUNT-7", amount: 25000, currency: "IRR", status: "paid", createdAt: "2026-10-21T10:00:00.000Z", planNameFa: "کلاب", planNameEn: "Club", membershipPeriod: { startedAt: "2026-10-21T10:00:00.000Z", expiresAt: "2026-11-20T10:00:00.000Z" } },
      ],
    });
  });
});
