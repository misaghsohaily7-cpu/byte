import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  gate: vi.fn(),
  rateLimit: vi.fn(),
  updateMany: vi.fn(),
  deleteMany: vi.fn(),
  findFirst: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ db: { productionProject: h } }));
vi.mock("@/lib/production-project-access", () => ({ requireProductionProjectAccess: h.gate }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: h.rateLimit,
  rateLimitAsync: (...args: unknown[]) =>
    Promise.resolve((h.rateLimit as (...a: unknown[]) => boolean)(...args)),
}));
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }));

import { DELETE, PATCH } from "./route";

const context = { params: Promise.resolve({ id: "belongs-to-another-user" }) };
const project = {
  title: "New title",
  scenarios: [{
    id: "scenario-1",
    name: "Base",
    outputCount: 2,
    ingredients: [{ id: "flour", name: "Flour", grams: 100, pricePerKgToman: 1000 }],
  }],
};

describe("/api/me/production-projects/[id] ownership", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.gate.mockResolvedValue({ ok: true, userId: "signed-in-user", canEdit: true });
    h.rateLimit.mockReturnValue(true);
    h.updateMany.mockResolvedValue({ count: 0 });
    h.deleteMany.mockResolvedValue({ count: 0 });
    h.findFirst.mockResolvedValue(null);
  });

  it("does not modify another account's project even when its id is supplied", async () => {
    const response = await PATCH(new Request("http://byte.test/api/me/production-projects/x", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(project),
    }), context);

    expect(response.status).toBe(404);
    expect(h.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "belongs-to-another-user", userId: "signed-in-user" },
    }));
  });

  it("does not delete another account's project", async () => {
    const response = await DELETE(new Request("http://byte.test/api/me/production-projects/x"), context);

    expect(response.status).toBe(404);
    expect(h.deleteMany).toHaveBeenCalledWith({
      where: { id: "belongs-to-another-user", userId: "signed-in-user" },
    });
  });

  it("never attempts a write when the live session gate rejects the caller", async () => {
    h.gate.mockResolvedValue({ ok: false, res: new Response(null, { status: 401 }) });
    const response = await DELETE(new Request("http://byte.test/api/me/production-projects/x"), context);
    expect(response.status).toBe(401);
    expect(h.deleteMany).not.toHaveBeenCalled();
  });
});
