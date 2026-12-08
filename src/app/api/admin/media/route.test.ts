import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  guard: { ok: true as boolean, userId: "creator-1", role: "user", isCreator: true, creatorOnly: true },
  findMany: vi.fn(),
  count: vi.fn(),
  rateLimit: vi.fn(() => true),
}));

vi.mock("@/lib/admin-guard", () => ({ requirePanelOrCreator: async () => harness.guard }));
vi.mock("@/lib/db", () => ({ db: { media: { findMany: harness.findMany, count: harness.count } } }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: harness.rateLimit,
  rateLimitAsync: (...args: unknown[]) => Promise.resolve((harness.rateLimit as (...a: unknown[]) => boolean)(...args)),
}));

import { GET, POST } from "./route";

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
      skip: 10,
      take: 10,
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

describe("POST /api/admin/media request boundaries", () => {
  beforeEach(() => {
    harness.guard = { ok: true, userId: "creator-1", role: "user", isCreator: true, creatorOnly: true };
    harness.rateLimit.mockReset().mockReturnValue(true);
  });

  it("rejects an unauthorized upload before parsing the request body", async () => {
    harness.guard = { ok: false, res: Response.json({ error: "forbidden" }, { status: 403 }) } as never;
    const response = await POST(new Request("http://localhost/api/admin/media", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=abc" },
      body: "not parsed",
    }));
    expect(response.status).toBe(403);
    expect(harness.rateLimit).not.toHaveBeenCalled();
  });

  it("rejects oversized multipart bodies before parsing or storage", async () => {
    const response = await POST(new Request("http://localhost/api/admin/media", {
      method: "POST",
      headers: {
        "content-type": "multipart/form-data; boundary=abc",
        "content-length": String(5 * 1024 * 1024 + 128 * 1024 + 1),
      },
    }));
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: "too_large" });
  });

  it("rejects missing multipart boundaries and malformed bodies as client errors", async () => {
    const missingBoundary = await POST(new Request("http://localhost/api/admin/media", {
      method: "POST",
      headers: { "content-type": "multipart/form-data" },
      body: "invalid",
    }));
    expect(missingBoundary.status).toBe(415);

    const malformed = await POST(new Request("http://localhost/api/admin/media", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=abc" },
      body: "invalid",
    }));
    expect(malformed.status).toBe(400);
    expect(await malformed.json()).toEqual({ error: "invalid_body" });
  });

  it("shares the per-user upload limit with the primary-image upload route", async () => {
    harness.rateLimit.mockReturnValue(false);
    const response = await POST(new Request("http://localhost/api/admin/media", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=abc" },
      body: "ignored",
    }));
    expect(response.status).toBe(429);
    expect(harness.rateLimit).toHaveBeenCalledWith("a-upload:creator-1", 40, 10 * 60_000);
  });
});
