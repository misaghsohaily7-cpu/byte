import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  gate: vi.fn(),
  rateLimit: vi.fn(),
  findMany: vi.fn(),
  create: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ db: { productionProject: { findMany: h.findMany, create: h.create } } }));
vi.mock("@/lib/production-project-access", () => ({ requireProductionProjectAccess: h.gate }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: h.rateLimit,
  rateLimitAsync: (...args: unknown[]) =>
    Promise.resolve((h.rateLimit as (...a: unknown[]) => boolean)(...args)),
}));
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }));

import { GET, POST } from "./route";

const validProject = {
  title: "Bread batch",
  scenarios: [{
    id: "scenario-1",
    name: "Base",
    outputCount: 10,
    ingredients: [{ id: "ingredient-1", name: "Flour", grams: 1000, pricePerKgToman: 120_000 }],
  }],
};

describe("/api/me/production-projects", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.gate.mockResolvedValue({ ok: true, userId: "owner-1", canEdit: true });
    h.rateLimit.mockReturnValue(true);
    h.findMany.mockResolvedValue([]);
    h.create.mockImplementation(async ({ data }) => ({ id: "project-1", ...data, createdAt: new Date(), updatedAt: new Date() }));
  });

  it("lists only the authenticated owner's saved projects", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(h.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "owner-1" }, take: 100 }));
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("creates a validated project for the owner", async () => {
    const response = await POST(new Request("http://byte.test/api/me/production-projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validProject),
    }));
    expect(response.status).toBe(201);
    expect(h.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ userId: "owner-1", title: "Bread batch" }) }));
  });

  it("rejects invalid scenario counts before writing", async () => {
    const response = await POST(new Request("http://byte.test/api/me/production-projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...validProject, scenarios: [...validProject.scenarios, ...validProject.scenarios, ...validProject.scenarios, ...validProject.scenarios] }),
    }));
    expect(response.status).toBe(400);
    expect(h.create).not.toHaveBeenCalled();
  });

  it("rejects writes when the account is not Pro", async () => {
    h.gate.mockResolvedValue({ ok: false, res: new Response(JSON.stringify({ error: "pro_membership_required" }), { status: 403 }) });
    const response = await POST(new Request("http://byte.test/api/me/production-projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validProject),
    }));
    expect(response.status).toBe(403);
    expect(h.create).not.toHaveBeenCalled();
  });
});
