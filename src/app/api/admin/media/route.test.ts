import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  guard: { ok: true as boolean, userId: "creator-1", role: "user", isCreator: true, creatorOnly: true },
  findMany: vi.fn(),
  count: vi.fn(),
}));

vi.mock("@/lib/admin-guard", () => ({ requirePanelOrCreator: async () => harness.guard }));
vi.mock("@/lib/db", () => ({ db: { media: { findMany: harness.findMany, count: harness.count } } }));

import { GET } from "./route";

describe("GET /api/admin/media", () => {
  beforeEach(() => {
    harness.guard = { ok: true, userId: "creator-1", role: "user", isCreator: true, creatorOnly: true };
    harness.findMany.mockReset().mockResolvedValue([]);
    harness.count.mockReset().mockResolvedValue(0);
  });

  it("limits an influencer's direct API listing and count to their own uploads", async () => {
    const response = await GET(new Request("http://localhost/api/admin/media?page=2"));
    expect(response.status).toBe(200);
    expect(harness.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { createdBy: "creator-1" },
      skip: 24,
    }));
    expect(harness.count).toHaveBeenCalledWith({ where: { createdBy: "creator-1" } });
  });

  it("keeps the full library for panel staff", async () => {
    harness.guard = { ok: true, userId: "editor-1", role: "editor", isCreator: false, creatorOnly: false };
    await GET(new Request("http://localhost/api/admin/media"));
    expect(harness.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: undefined }));
    expect(harness.count).toHaveBeenCalledWith({ where: undefined });
  });
});
