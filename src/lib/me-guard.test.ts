import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  session: null as null | { user?: { id?: string; sver?: number; usernameRequired?: boolean } },
  live: null as null | { id: string; sessionVersion: number },
  getLiveUser: vi.fn(),
}));

vi.mock("next-auth", () => ({ getServerSession: vi.fn(async () => state.session) }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/repositories/users", () => ({
  getLiveUser: state.getLiveUser,
  sessionVersionMatches: (version: number | undefined, live: typeof state.live) =>
    live !== null && (version ?? 0) === live.sessionVersion,
}));

import { requireLiveMe } from "@/lib/me-guard";

describe("requireLiveMe", () => {
  beforeEach(() => {
    state.session = null;
    state.live = null;
    state.getLiveUser.mockReset().mockImplementation(async () => state.live);
  });

  it("rejects an anonymous session without looking up any account", async () => {
    const result = await requireLiveMe();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.res.status).toBe(401);
    expect(state.getLiveUser).not.toHaveBeenCalled();
  });

  it("requires username completion before profile access", async () => {
    state.session = { user: { id: "session-user", usernameRequired: true, sver: 2 } };
    const result = await requireLiveMe();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.res.status).toBe(428);
    expect(state.getLiveUser).not.toHaveBeenCalled();
  });

  it.each([
    ["deleted or inactive account", null, 2],
    ["expired session version", { id: "session-user", sessionVersion: 3 }, 2],
  ])("rejects %s", async (_case, live, tokenVersion) => {
    state.session = { user: { id: "session-user", sver: tokenVersion } };
    state.live = live;
    const result = await requireLiveMe();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.res.status).toBe(401);
    expect(state.getLiveUser).toHaveBeenCalledWith("session-user");
  });

  it("uses the live database identity and version rather than a role from the cookie", async () => {
    state.session = { user: { id: "session-user", sver: 5 } };
    state.live = { id: "session-user", sessionVersion: 5 };
    await expect(requireLiveMe()).resolves.toEqual({ ok: true, userId: "session-user", sver: 5 });
    expect(state.getLiveUser).toHaveBeenCalledWith("session-user");
  });
});
