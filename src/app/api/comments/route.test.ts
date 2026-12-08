import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  gate: {
    ok: true as boolean,
    userId: "user-1",
    sver: 0,
    res: Response.json({ error: "unauthorized" }, { status: 401 }),
  },
  rateAllowed: true,
  targetExists: true,
  listPublicComments: vi.fn(),
  createComment: vi.fn(),
}));

vi.mock("@/lib/me-guard", () => ({
  requireLiveMe: async () =>
    harness.gate.ok
      ? { ok: true as const, userId: harness.gate.userId, sver: harness.gate.sver }
      : { ok: false as const, res: harness.gate.res },
}));

vi.mock("@/lib/rate-limit", () => ({
  rateLimitAsync: async () => harness.rateAllowed,
}));

vi.mock("@/lib/repositories/comments", async () => {
  const actual = await vi.importActual<typeof import("@/lib/repositories/comments")>(
    "@/lib/repositories/comments",
  );
  return {
    ...actual,
    commentTargetExists: async () => harness.targetExists,
    listPublicComments: harness.listPublicComments,
    createComment: harness.createComment,
  };
});

import { GET, POST } from "./route";

const jsonPost = (body: unknown) =>
  new Request("http://byte.test/api/comments", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

describe("/api/comments route", () => {
  beforeEach(() => {
    harness.gate = {
      ok: true,
      userId: "user-1",
      sver: 0,
      res: Response.json({ error: "unauthorized" }, { status: 401 }),
    };
    harness.rateAllowed = true;
    harness.targetExists = true;
    harness.listPublicComments.mockReset().mockResolvedValue([
      {
        id: "c1",
        text: "Hello",
        createdAt: "2026-10-20T08:00:00.000Z",
        authorName: "Baker",
        authorUsername: "baker",
        authorHref: "/members/baker",
        isStaff: false,
        parentId: null,
        photoUrl: "https://cdn.example.com/loaf.jpg",
      },
    ]);
    harness.createComment.mockReset().mockResolvedValue({
      ok: true,
      id: "c-new",
      status: "published",
    });
  });

  it("GET returns published comments including parentId and photoUrl", async () => {
    const res = await GET(new Request("http://byte.test/api/comments?contentType=article&contentId=a1"));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.comments).toHaveLength(1);
    expect(data.comments[0].photoUrl).toBe("https://cdn.example.com/loaf.jpg");
    expect(data.comments[0].parentId).toBeNull();
  });

  it("POST rejects unauthenticated requests with 401", async () => {
    harness.gate.ok = false;
    const res = await POST(jsonPost({ contentType: "article", contentId: "a1", text: "Hi" }));
    expect(res.status).toBe(401);
  });

  it("POST rejects unsafe photoUrl values (XSS & SSRF) with 400 invalid_photo_url", async () => {
    for (const bad of [
      "javascript:alert(1)",
      "data:image/svg+xml,<svg/>",
      "https://127.0.0.1/secret.png",
      "https://169.254.169.254/latest/meta-data",
      "http://cdn.example.com/a.jpg",
    ]) {
      const res = await POST(
        jsonPost({ contentType: "article", contentId: "a1", text: "Hi", photoUrl: bad }),
      );
      expect(res.status, bad).toBe(400);
      expect(await res.json()).toEqual({ error: "invalid_photo_url" });
    }
    expect(harness.createComment).not.toHaveBeenCalled();
  });

  it("POST passes parentId and safe photoUrl through to createComment", async () => {
    const res = await POST(
      jsonPost({
        contentType: "variation",
        contentId: "v1",
        text: "Great crumb!",
        parentId: "c1",
        photoUrl: "https://cdn.example.com/crumb.webp",
      }),
    );
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true, id: "c-new", status: "published" });
    expect(harness.createComment).toHaveBeenCalledWith({
      authorId: "user-1",
      contentType: "variation",
      contentId: "v1",
      text: "Great crumb!",
      parentId: "c1",
      photoUrl: "https://cdn.example.com/crumb.webp",
    });
  });

  it("POST returns 400 invalid_parent when repository rejects nested or missing parent", async () => {
    harness.createComment.mockResolvedValue({ ok: false, error: "invalid_parent" });
    const res = await POST(
      jsonPost({
        contentType: "article",
        contentId: "a1",
        text: "Reply",
        parentId: "nested-reply-id",
      }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_parent" });
  });

  it("POST returns 429 when rate limited", async () => {
    harness.rateAllowed = false;
    const res = await POST(jsonPost({ contentType: "article", contentId: "a1", text: "Hi" }));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "rate_limited" });
  });
});
