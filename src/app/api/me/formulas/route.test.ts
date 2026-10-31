import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  requireLiveMe: vi.fn(),
  getClubPolicy: vi.fn(),
  getFeaturePolicy: vi.fn(),
  canUseClubFeature: vi.fn(),
  resolveViewer: vi.fn(),
  findMany: vi.fn(),
  deleteMany: vi.fn(),
  transaction: vi.fn(),
  txFindMany: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    savedFormula: { findMany: h.findMany, deleteMany: h.deleteMany },
    $transaction: h.transaction,
  },
}));
vi.mock("@/lib/me-guard", () => ({ requireLiveMe: h.requireLiveMe }));
vi.mock("@/lib/club-policy", () => ({
  getClubPolicy: h.getClubPolicy,
  getFeaturePolicy: h.getFeaturePolicy,
  canUseClubFeature: h.canUseClubFeature,
}));
vi.mock("@/lib/membership", () => ({ resolveViewer: h.resolveViewer }));

import { DELETE, POST } from "./route";

const newFormula = {
  key: "formula-new",
  ts: 200,
  label_fa: "فرمول تازه",
  label_en: "New formula",
  mode: "flour",
  pcts: [100, 65],
  anchor: { flourG: 1000 },
};

describe("/api/me/formulas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.requireLiveMe.mockResolvedValue({ ok: true, userId: "user-1" });
    h.getClubPolicy.mockResolvedValue({ savedFormulaLimit: 24 });
    h.getFeaturePolicy.mockReturnValue({ minAccessLevel: "public", status: "active", usageEnabled: true });
    h.canUseClubFeature.mockReturnValue(true);
    h.resolveViewer.mockResolvedValue({ userId: "user-1", accessLevel: "public" });
    h.findMany.mockResolvedValue([]);
    h.deleteMany.mockResolvedValue({ count: 1 });
    h.txFindMany.mockResolvedValue([]);
    h.upsert.mockResolvedValue({});
    h.transaction.mockImplementation(async (callback: (tx: unknown) => unknown) => callback({
      savedFormula: { findMany: h.txFindMany, upsert: h.upsert },
    }));
  });

  it("lets users update existing formulas after an admin lowers the cap below their shelf size", async () => {
    h.txFindMany.mockResolvedValue([
      { key: "formula-new", ts: BigInt(100) },
      ...Array.from({ length: 29 }, (_, index) => ({ key: `legacy-${index}`, ts: BigInt(index) })),
    ]);

    const response = await POST(new Request("https://byte.test/api/me/formulas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "merge", formulas: [newFormula] }),
    }));

    expect(response.status).toBe(200);
    expect(h.upsert).toHaveBeenCalledTimes(1);
  });

  it("blocks adding a new formula once the saved shelf exceeds its current limit", async () => {
    h.txFindMany.mockResolvedValue(Array.from({ length: 24 }, (_, index) => ({ key: `existing-${index}`, ts: BigInt(index) })));

    const response = await POST(new Request("https://byte.test/api/me/formulas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "merge", formulas: [newFormula] }),
    }));

    expect(response.status).toBe(409);
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it("keeps deletion available and returns only the configured cap without caching", async () => {
    const response = await DELETE(new Request("https://byte.test/api/me/formulas?key=old", { method: "DELETE" }));

    expect(response.status).toBe(200);
    expect(h.deleteMany).toHaveBeenCalledWith({ where: { userId: "user-1", key: "old" } });
    expect(h.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 24 }));
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
});
