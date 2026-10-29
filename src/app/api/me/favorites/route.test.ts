import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/me-guard", () => ({ requireLiveMe: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: {
    favorite: {
      createMany: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
  },
}));

import { db } from "@/lib/db";
import { requireLiveMe } from "@/lib/me-guard";
import { POST } from "./route";

describe("POST /api/me/favorites merge", () => {
  beforeEach(() => {
    vi.mocked(requireLiveMe).mockReset().mockResolvedValue({ ok: true, userId: "user-1" } as never);
    vi.mocked(db.favorite.createMany).mockReset().mockResolvedValue({ count: 3 });
    vi.mocked(db.favorite.findMany).mockReset().mockResolvedValue([
      { contentType: "recipe", contentId: "pizza" },
      { contentType: "article", contentId: "fermentation" },
    ] as never);
    vi.mocked(db.favorite.findUnique).mockReset();
  });

  it("unions up to 500 items in one insert, dedupes the input, and reads the shelf once", async () => {
    const request = new Request("http://localhost/api/me/favorites", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        mode: "merge",
        items: [
          { type: "recipe", id: "pizza" },
          { type: "recipe", id: "pizza" },
          { type: "article", id: "fermentation" },
        ],
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([
      { contentType: "recipe", contentId: "pizza" },
      { contentType: "article", contentId: "fermentation" },
    ]);
    expect(db.favorite.createMany).toHaveBeenCalledTimes(1);
    expect(db.favorite.createMany).toHaveBeenCalledWith({
      data: [
        { userId: "user-1", contentType: "recipe", contentId: "pizza" },
        { userId: "user-1", contentType: "article", contentId: "fermentation" },
      ],
      skipDuplicates: true,
    });
    expect(db.favorite.findMany).toHaveBeenCalledTimes(1);
    expect(db.favorite.findUnique).not.toHaveBeenCalled();
  });

  it("skips the insert for an empty local shelf", async () => {
    const request = new Request("http://localhost/api/me/favorites", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "merge", items: [] }),
    });

    const response = await POST(request);

    expect(response.status).toBe(200);
    expect(db.favorite.createMany).not.toHaveBeenCalled();
    expect(db.favorite.findMany).toHaveBeenCalledTimes(1);
  });
});
