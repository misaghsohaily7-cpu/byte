import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerSession, getLiveUser, isAdminRole, sessionVersionMatches, findActiveSubscription } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getLiveUser: vi.fn(),
  isAdminRole: vi.fn(),
  sessionVersionMatches: vi.fn(),
  findActiveSubscription: vi.fn(),
}));

vi.mock("next-auth", () => ({ getServerSession }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/repositories/users", () => ({
  getLiveUser,
  isAdminRole,
  sessionVersionMatches,
}));
vi.mock("@/lib/repositories/payments", () => ({ findActiveSubscription }));

import { resolveViewer } from "./membership";

describe("resolveViewer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not let a revoked session use an active subscription", async () => {
    getServerSession.mockResolvedValue({ user: { id: "u1", sver: 1 } });
    getLiveUser.mockResolvedValue({ id: "u1", role: "user", sessionVersion: 2 });
    sessionVersionMatches.mockReturnValue(false);

    await expect(resolveViewer()).resolves.toEqual({
      userId: null,
      accessLevel: "public",
      unlocked: false,
      via: "anonymous",
    });
    expect(findActiveSubscription).not.toHaveBeenCalled();
  });

  it("opens membership content only after the current session is verified", async () => {
    getServerSession.mockResolvedValue({ user: { id: "u1", sver: 2 } });
    getLiveUser.mockResolvedValue({ id: "u1", role: "user", sessionVersion: 2 });
    sessionVersionMatches.mockReturnValue(true);
    findActiveSubscription.mockResolvedValue({ id: "sub1", plan: { accessLevel: "club" } });

    await expect(resolveViewer()).resolves.toEqual({
      userId: "u1",
      accessLevel: "club",
      unlocked: true,
      via: "member",
    });
    expect(findActiveSubscription).toHaveBeenCalledWith("u1");
  });
});
