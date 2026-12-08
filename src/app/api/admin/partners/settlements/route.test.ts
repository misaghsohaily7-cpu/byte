import { NextResponse } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  getPartnerSettlementOverview: vi.fn(),
  recordPartnerSettlement: vi.fn(),
}));

vi.mock("@/lib/admin-guard", () => ({
  requireAdmin: mocks.requireAdmin,
}));

vi.mock("@/lib/repositories/partner-settlements", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/repositories/partner-settlements")>();
  return {
    ...original,
    getPartnerSettlementOverview: mocks.getPartnerSettlementOverview,
    recordPartnerSettlement: mocks.recordPartnerSettlement,
  };
});

import { PartnerSettlementError } from "@/lib/repositories/partner-settlements";
import { GET, POST } from "./route";

afterEach(() => {
  vi.clearAllMocks();
});

describe("/api/admin/partners/settlements", () => {
  it("blocks non-admin access on GET and POST", async () => {
    const forbidden = NextResponse.json({ error: "forbidden" }, { status: 403 });
    mocks.requireAdmin.mockResolvedValue({ ok: false, res: forbidden });

    const getRes = await GET(new Request("http://localhost:3000/api/admin/partners/settlements"));
    expect(getRes.status).toBe(403);

    const postRes = await POST(
      new Request("http://localhost:3000/api/admin/partners/settlements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(postRes.status).toBe(403);
  });

  it("returns overview and history on GET with optional partnerId filter", async () => {
    mocks.requireAdmin.mockResolvedValueOnce({ ok: true, userId: "admin-1" });
    mocks.getPartnerSettlementOverview.mockResolvedValueOnce({
      partners: [{ partnerId: "p-1", unsettledNetToman: "500000" }],
      history: [],
    });

    const res = await GET(
      new Request("http://localhost:3000/api/admin/partners/settlements?partnerId=p-1"),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(mocks.getPartnerSettlementOverview).toHaveBeenCalledWith("p-1");
    await expect(res.json()).resolves.toEqual({
      partners: [{ partnerId: "p-1", unsettledNetToman: "500000" }],
      history: [],
    });
  });

  it("records a settlement batch on POST and maps domain errors cleanly", async () => {
    mocks.requireAdmin.mockResolvedValue({ ok: true, userId: "admin-42" });

    const badReq = await POST(
      new Request("http://localhost:3000/api/admin/partners/settlements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ partnerId: "p-1", fulfillmentIds: [], referenceCode: "X" }),
      }),
    );
    expect(badReq.status).toBe(400);

    mocks.recordPartnerSettlement.mockResolvedValueOnce({
      id: "batch-9",
      partnerId: "p-1",
      fulfillmentIds: ["f-1"],
      totalGross: "100000",
      totalCommission: "15000",
      totalNet: "85000",
      iban: "IR123",
      referenceCode: "PAYA-1234",
      note: "monthly",
      settledAt: "2026-12-08T12:00:00.000Z",
      settledBy: "admin-42",
    });

    const okRes = await POST(
      new Request("http://localhost:3000/api/admin/partners/settlements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partnerId: "p-1",
          fulfillmentIds: ["f-1"],
          referenceCode: "PAYA-1234",
          note: "monthly",
        }),
      }),
    );
    expect(okRes.status).toBe(201);
    expect(mocks.recordPartnerSettlement).toHaveBeenCalledWith({
      partnerId: "p-1",
      fulfillmentIds: ["f-1"],
      referenceCode: "PAYA-1234",
      note: "monthly",
      adminUserId: "admin-42",
    });

    mocks.recordPartnerSettlement.mockRejectedValueOnce(new PartnerSettlementError("already_settled"));
    const dupRes = await POST(
      new Request("http://localhost:3000/api/admin/partners/settlements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partnerId: "p-1",
          fulfillmentIds: ["f-1"],
          referenceCode: "PAYA-DUP",
        }),
      }),
    );
    expect(dupRes.status).toBe(409);

    mocks.recordPartnerSettlement.mockRejectedValueOnce(new PartnerSettlementError("partner_not_found"));
    const missingRes = await POST(
      new Request("http://localhost:3000/api/admin/partners/settlements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partnerId: "missing",
          fulfillmentIds: ["f-1"],
          referenceCode: "PAYA-404",
        }),
      }),
    );
    expect(missingRes.status).toBe(404);
  });
});
