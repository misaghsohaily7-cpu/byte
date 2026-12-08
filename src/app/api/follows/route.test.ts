import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  gate: {
    ok: true as boolean,
    userId: "viewer-1",
    sver: 0,
    res: Response.json({ error: "unauthorized" }, { status: 401 }),
  },
  sessionUser: null as { id: string; sver: number } | null,
  liveUser: null as { id: string; sessionVersion: number } | null,
  rateAllowed: true,
  getFollowSummary: vi.fn(),
  toggleFollow: vi.fn(),
  unfollowTarget: vi.fn(),
}));

vi.mock("next-auth", () => ({
  getServerSession: async () => (harness.sessionUser ? { user: harness.sessionUser } : null),
}));

vi.mock("@/lib/mobile-auth", () => ({
  readBearerFromNextHeaders: async () => ({ present: false as const }),
  verifyMobileAccessToken: vi.fn(),
}));

vi.mock("@/lib/me-guard", () => ({
  requireLiveMe: async () =>
    harness.gate.ok
      ? { ok: true as const, userId: harness.gate.userId, sver: harness.gate.sver }
      : { ok: false as const, res: harness.gate.res },
}));

vi.mock("@/lib/repositories/users", () => ({
  getLiveUser: async () => harness.liveUser,
  sessionVersionMatches: (sver: number | undefined, live: { sessionVersion: number }) =>
    sver === live.sessionVersion,
}));

vi.mock("@/lib/rate-limit", () => ({
  rateLimitAsync: async () => harness.rateAllowed,
}));

vi.mock("@/lib/repositories/follows", async () => {
  const actual = await vi.importActual<typeof import("@/lib/repositories/follows")>(
    "@/lib/repositories/follows",
  );
  return {
    ...actual,
    getFollowSummary: harness.getFollowSummary,
    toggleFollow: harness.toggleFollow,
    unfollowTarget: harness.unfollowTarget,
  };
});

import { DELETE, GET, POST } from "./route";

describe("/api/follows route", () => {
  beforeEach(() => {
    harness.gate = {
      ok: true,
      userId: "viewer-1",
      sver: 0,
      res: Response.json({ error: "unauthorized" }, { status: 401 }),
    };
    harness.sessionUser = null;
    harness.liveUser = null;
    harness.rateAllowed = true;
    harness.getFollowSummary.mockReset().mockResolvedValue({
      targetId: "creator-1",
      count: 12,
      following: false,
    });
    harness.toggleFollow.mockReset().mockResolvedValue({
      ok: true,
      following: true,
      count: 13,
      targetId: "creator-1",
    });
    harness.unfollowTarget.mockReset().mockResolvedValue({
      ok: true,
      following: false,
      count: 12,
      targetId: "creator-1",
    });
  });

  it("GET returns count and following=false for guests", async () => {
    const res = await GET(
      new Request("http://byte.test/api/follows?targetType=creator&targetId=creator-1"),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ count: 12, following: false });
    expect(harness.getFollowSummary).toHaveBeenCalledWith("creator", "creator-1", null);
  });

  it("GET passes verified live viewerId when signed in", async () => {
    harness.sessionUser = { id: "viewer-1", sver: 2 };
    harness.liveUser = { id: "viewer-1", sessionVersion: 2 };
    harness.getFollowSummary.mockResolvedValue({
      targetId: "creator-1",
      count: 12,
      following: true,
    });

    const res = await GET(
      new Request("http://byte.test/api/follows?targetType=creator&targetId=creator-1"),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ count: 12, following: true });
    expect(harness.getFollowSummary).toHaveBeenCalledWith("creator", "creator-1", "viewer-1");
  });

  it("GET validates query parameters and maps missing targets to 404", async () => {
    const bad = await GET(new Request("http://byte.test/api/follows?targetType=other&targetId=x"));
    expect(bad.status).toBe(400);

    harness.getFollowSummary.mockResolvedValue(null);
    const missing = await GET(
      new Request("http://byte.test/api/follows?targetType=partner&targetId=missing"),
    );
    expect(missing.status).toBe(404);
  });

  it("POST requires authentication, enforces rate limit, and toggles follow", async () => {
    harness.gate.ok = false;
    const unauth = await POST(
      new Request("http://byte.test/api/follows", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ targetType: "creator", targetId: "creator-1" }),
      }),
    );
    expect(unauth.status).toBe(401);

    harness.gate.ok = true;
    const ok = await POST(
      new Request("http://byte.test/api/follows", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ targetType: "creator", targetId: "creator-1" }),
      }),
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true, following: true, count: 13 });

    harness.toggleFollow.mockResolvedValue({ ok: false, error: "cannot_follow_self" });
    const selfRes = await POST(
      new Request("http://byte.test/api/follows", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ targetType: "creator", targetId: "viewer-1" }),
      }),
    );
    expect(selfRes.status).toBe(400);
    expect(await selfRes.json()).toEqual({ error: "cannot_follow_self" });

    harness.rateAllowed = false;
    const limited = await POST(
      new Request("http://byte.test/api/follows", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ targetType: "partner", targetId: "brand-1" }),
      }),
    );
    expect(limited.status).toBe(429);
  });

  it("DELETE idempotently unfollows a target", async () => {
    const res = await DELETE(
      new Request("http://byte.test/api/follows?targetType=partner&targetId=brand-1", {
        method: "DELETE",
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, following: false, count: 12 });
    expect(harness.unfollowTarget).toHaveBeenCalledWith("viewer-1", "partner", "brand-1");
  });
});
