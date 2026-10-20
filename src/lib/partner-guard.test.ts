import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  session: null as
    | { user?: { id?: string; name?: string | null; sver?: number } }
    | null,
  live: null as { id: string; role: string; sessionVersion: number; isActive?: boolean } | null,
  partnerLookup: vi.fn(),
  partnerFindUnique: vi.fn(),
}));

vi.mock("next-auth", () => ({
  getServerSession: async () => harness.session,
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`REDIRECT:${path}`);
  },
}));

vi.mock("@/lib/auth", () => ({ authOptions: {} }));

vi.mock("@/lib/repositories/users", () => ({
  getLiveUser: async () => harness.live,
  sessionVersionMatches: (version: number | undefined, live: typeof harness.live) =>
    live !== null && (version ?? 0) === live.sessionVersion,
}));

vi.mock("@/lib/repositories/partners", () => ({
  getPartnerByUserId: harness.partnerLookup,
}));

vi.mock("@/lib/db", () => ({
  db: { partner: { findUnique: harness.partnerFindUnique } },
}));

import {
  getPartnerPageUser,
  requireApprovedPartnerPage,
  requirePartnerPageUser,
  requirePartner,
  requireSessionUser,
} from "@/lib/partner-guard";

describe("partner page and API session gates", () => {
  beforeEach(() => {
    harness.session = null;
    harness.live = null;
    harness.partnerLookup.mockReset();
    harness.partnerFindUnique.mockReset();
  });

  it("treats anonymous visitors as unauthenticated", async () => {
    expect(await getPartnerPageUser()).toBeNull();
    const result = await requireSessionUser();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.res.status).toBe(401);
  });

  it.each([
    ["deactivated account", null],
    ["stale session version", { id: "u1", role: "user", sessionVersion: 8 }],
  ])("rejects a %s before partner data can be loaded", async (_case, live) => {
    harness.session = { user: { id: "u1", name: "Creator", sver: 7 } };
    harness.live = live;

    expect(await getPartnerPageUser()).toBeNull();
    const result = await requireSessionUser();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.res.status).toBe(403);
    expect(harness.partnerLookup).not.toHaveBeenCalled();
  });

  it("resolves the live role and display name for a valid session", async () => {
    harness.session = { user: { id: "u1", name: "Creator", sver: 7 } };
    harness.live = { id: "u1", role: "user", sessionVersion: 7, isActive: true };

    await expect(getPartnerPageUser()).resolves.toEqual({
      userId: "u1",
      name: "Creator",
      role: "user",
    });
    await expect(requireSessionUser()).resolves.toMatchObject({ ok: true, userId: "u1" });
  });

  it("sends anonymous and stale visitors back through sign-in with their return path", async () => {
    await expect(requirePartnerPageUser("/partner/products")).rejects.toThrow(
      "REDIRECT:/login?callbackUrl=%2Fpartner%2Fproducts",
    );

    harness.session = { user: { id: "u1", sver: 7 } };
    harness.live = { id: "u1", role: "user", sessionVersion: 8, isActive: true };
    await expect(requirePartnerPageUser("/partner")).rejects.toThrow(
      "REDIRECT:/login?callbackUrl=%2Fpartner",
    );
  });

  it.each(["user", "influencer", "editor", "admin"])(
    "treats an approved Partner relationship as separate from the account role (%s)",
    async (role) => {
      harness.session = { user: { id: "u1", sver: 7 } };
      harness.live = { id: "u1", role, sessionVersion: 7, isActive: true };
      harness.partnerFindUnique.mockResolvedValue({ id: "p1", userId: "u1", status: "approved" });

      await expect(requirePartner()).resolves.toMatchObject({ ok: true, partner: { id: "p1" } });
    },
  );

  it.each([null, "pending", "rejected", "suspended"])(
    "does not grant partner writes for status %s",
    async (status) => {
      harness.session = { user: { id: "u1", sver: 7 } };
      harness.live = { id: "u1", role: "user", sessionVersion: 7, isActive: true };
      harness.partnerFindUnique.mockResolvedValue(
        status === null ? null : { id: "p1", userId: "u1", status },
      );

      const result = await requirePartner();
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.res.status).toBe(403);
    },
  );

  it("only loads approved partner page data after a live session is validated", async () => {
    harness.session = { user: { id: "u1", sver: 7 } };
    harness.live = { id: "u1", role: "user", sessionVersion: 7, isActive: true };
    harness.partnerLookup.mockResolvedValue({ id: "p1", status: "approved", verticals: [] });

    await expect(requireApprovedPartnerPage("/partner/products")).resolves.toMatchObject({
      userId: "u1",
      partner: { id: "p1", status: "approved" },
    });

    harness.partnerLookup.mockResolvedValue({ id: "p2", status: "pending" });
    await expect(requireApprovedPartnerPage("/partner/products")).rejects.toThrow("REDIRECT:/partner");
  });
});
