import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  guard: { ok: true as boolean, userId: "creator-1", role: "user", isCreator: true, creatorOnly: true },
  updateMany: vi.fn(),
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  deleteMany: vi.fn(),
  storageDelete: vi.fn(),
}));

vi.mock("@/lib/admin-guard", () => ({ requirePanelOrCreator: async () => harness.guard }));
vi.mock("@/lib/db", () => ({
  db: {
    media: {
      updateMany: harness.updateMany,
      findUnique: harness.findUnique,
      findFirst: harness.findFirst,
      deleteMany: harness.deleteMany,
    },
  },
}));
vi.mock("@/lib/storage", () => ({
  getStorage: () => ({ delete: harness.storageDelete }),
}));

import { DELETE, PATCH } from "./route";

describe("/api/admin/media/[id] ownership", () => {
  const params = Promise.resolve({ id: "media-foreign" });

  beforeEach(() => {
    harness.guard = { ok: true, userId: "creator-1", role: "user", isCreator: true, creatorOnly: true };
    harness.updateMany.mockReset().mockResolvedValue({ count: 0 });
    harness.findUnique.mockReset();
    harness.findFirst.mockReset().mockResolvedValue(null);
    harness.deleteMany.mockReset();
    harness.storageDelete.mockReset();
  });

  it("returns not found when an influencer patches someone else's media id", async () => {
    const response = await PATCH(
      new Request("http://localhost/api/admin/media/media-foreign", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ altFa: "متن تازه" }),
      }),
      { params },
    );
    expect(response.status).toBe(404);
    expect(harness.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "media-foreign", createdBy: "creator-1" },
    }));
    expect(harness.findUnique).not.toHaveBeenCalled();
  });

  it("returns not found without touching storage for someone else's delete id", async () => {
    const response = await DELETE(new Request("http://localhost/api/admin/media/media-foreign"), { params });
    expect(response.status).toBe(404);
    expect(harness.findFirst).toHaveBeenCalledWith({
      where: { id: "media-foreign", createdBy: "creator-1" },
    });
    expect(harness.storageDelete).not.toHaveBeenCalled();
    expect(harness.deleteMany).not.toHaveBeenCalled();
  });

  it("allows an influencer to update only their own media", async () => {
    harness.updateMany.mockResolvedValue({ count: 1 });
    harness.findUnique.mockResolvedValue({
      id: "media-foreign", createdBy: "creator-1", altFa: "متن تازه", altEn: null,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    const response = await PATCH(
      new Request("http://localhost/api/admin/media/media-foreign", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ altFa: "متن تازه" }),
      }),
      { params },
    );
    expect(response.status).toBe(200);
    expect((await response.json()).altFa).toBe("متن تازه");
  });
});
