import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerSession, getLiveUser, isAdminRole, sessionVersionMatches, findActiveSubscription, createClubEntitlementSnapshot } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getLiveUser: vi.fn(),
  isAdminRole: vi.fn(),
  sessionVersionMatches: vi.fn(),
  findActiveSubscription: vi.fn(),
  createClubEntitlementSnapshot: vi.fn(),
}));

vi.mock("next-auth", () => ({ getServerSession }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/repositories/users", () => ({
  getLiveUser,
  isAdminRole,
  sessionVersionMatches,
}));
vi.mock("@/lib/repositories/payments", () => ({ findActiveSubscription }));
vi.mock("@/lib/club-policy", () => ({
  createClubEntitlementSnapshot,
  createInitialClubPolicy: () => ({ marker: "legacy-defaults" }),
}));

import { membershipCodeFor } from "@/lib/account-identity";
import { resolveViewer } from "./membership";

describe("resolveViewer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createClubEntitlementSnapshot.mockImplementation((_policy, accessLevel) => ({ schemaVersion: 1, accessLevel, features: ["saved-formulas"], tools: [] }));
  });

  it("does not let a revoked session use an active subscription", async () => {
    getServerSession.mockResolvedValue({ user: { id: "u1", sver: 1 } });
    getLiveUser.mockResolvedValue({ id: "u1", role: "user", sessionVersion: 2 });
    sessionVersionMatches.mockReturnValue(false);

    await expect(resolveViewer()).resolves.toEqual({
      userId: null,
      accessLevel: "public",
      entitlementSnapshot: null,
      unlocked: false,
      via: "anonymous",
    });
    expect(findActiveSubscription).not.toHaveBeenCalled();
  });

  it("opens membership content only after the current session is verified", async () => {
    getServerSession.mockResolvedValue({ user: { id: "u1", sver: 2 } });
    getLiveUser.mockResolvedValue({ id: "u1", role: "user", sessionVersion: 2 });
    sessionVersionMatches.mockReturnValue(true);
    const snapshot = { schemaVersion: 1, policyRevision: 3, accessLevel: "club", tools: ["ice-water"], features: ["saved-formulas"] };
    findActiveSubscription.mockResolvedValue({ id: "sub1", plan: { accessLevel: "club" }, periods: [{ entitlementSnapshot: snapshot }] });

    await expect(resolveViewer()).resolves.toEqual({
      userId: "u1",
      accessLevel: "club",
      subscriptionId: "sub1",
      membershipCode: membershipCodeFor({ subscriptionId: "sub1", accessLevel: "club" }),
      expiresAt: null,
      entitlementSnapshot: snapshot,
      unlocked: true,
      via: "member",
    });
    expect(findActiveSubscription).toHaveBeenCalledWith("u1");
  });

  it("grandfathers active memberships created before entitlement snapshots", async () => {
    getServerSession.mockResolvedValue({ user: { id: "u1", sver: 2 } });
    getLiveUser.mockResolvedValue({ id: "u1", role: "user", sessionVersion: 2 });
    sessionVersionMatches.mockReturnValue(true);
    findActiveSubscription.mockResolvedValue({ id: "legacy", plan: { accessLevel: "pro" }, periods: [], entitlementSnapshot: null });

    const viewer = await resolveViewer();
    expect(createClubEntitlementSnapshot).toHaveBeenCalledWith({ marker: "legacy-defaults" }, "pro");
    expect(viewer).toMatchObject({ userId: "u1", accessLevel: "pro", unlocked: true, via: "member" });
    expect(viewer.entitlementSnapshot).toMatchObject({ accessLevel: "pro" });
  });
});
