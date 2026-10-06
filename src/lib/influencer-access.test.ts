/**
 * influencer-access.test.ts (I2) — the PURE routing, nav and status rules.
 */
import { describe, expect, it } from "vitest";

import {
  CREATOR_HOME,
  creatorRecipeStatus,
  creatorStats,
  influencerRedirect,
  isInfluencerAllowedPath,
  navModeFor,
} from "./influencer-access";

describe("I2 — nav deck selection", () => {
  it("1. an influencer gets the creator deck", () => {
    expect(navModeFor("influencer")).toBe("influencer");
  });
  it("2. an editor gets the editor deck (unchanged)", () => {
    expect(navModeFor("editor")).toBe("editor");
    expect(navModeFor("staff")).toBe("editor");
    expect(navModeFor(null)).toBe("editor");
  });
  it("3. an admin gets the admin deck (unchanged)", () => {
    expect(navModeFor("admin")).toBe("admin");
  });
});

describe("I2 — influencer routing allow-list", () => {
  it("allows the creator home + its pages", () => {
    expect(isInfluencerAllowedPath(CREATOR_HOME)).toBe(true);
    expect(isInfluencerAllowedPath("/admin/creator/recipes")).toBe(true);
    expect(isInfluencerAllowedPath("/admin/creator/profile")).toBe(true);
  });

  it("allows recipe authoring (new + edit)", () => {
    expect(isInfluencerAllowedPath("/admin/recipes/new")).toBe(true);
    expect(isInfluencerAllowedPath("/admin/recipes/abc123/edit")).toBe(true);
    expect(isInfluencerAllowedPath("/admin/recipes/abc123/classic/edit")).toBe(true);
  });

  it("7/8. blocks other admin areas (redirected to the creator home)", () => {
    expect(influencerRedirect("influencer", "/admin/users")).toBe(CREATOR_HOME);
    expect(influencerRedirect("influencer", "/admin/ingredients")).toBe(CREATOR_HOME);
    expect(influencerRedirect("influencer", "/admin")).toBe(CREATOR_HOME);
    expect(influencerRedirect("influencer", "/admin/recipes")).toBe(CREATOR_HOME);
    expect(influencerRedirect("influencer", "/admin/media")).toBe(CREATOR_HOME);
  });

  it("never redirects non-influencers, login, or non-admin paths", () => {
    expect(influencerRedirect("editor", "/admin/users")).toBeNull();
    expect(influencerRedirect("admin", "/admin/users")).toBeNull();
    expect(influencerRedirect("influencer", "/admin/login")).toBeNull();
    expect(influencerRedirect("influencer", "/recipes/foo")).toBeNull();
    expect(influencerRedirect(null, "/admin/users")).toBeNull();
  });

  it("does not redirect an influencer already on an allowed path", () => {
    expect(influencerRedirect("influencer", "/admin/creator")).toBeNull();
    expect(influencerRedirect("influencer", "/admin/recipes/new")).toBeNull();
    expect(influencerRedirect("influencer", "/admin/recipes/x/edit")).toBeNull();
  });
});

describe("I2 — creator status derivation", () => {
  it("19. maps approvalStatus/published to the four creator states", () => {
    expect(creatorRecipeStatus({ published: false, approvalStatus: "approved" })).toBe("draft");
    expect(creatorRecipeStatus({ published: false, approvalStatus: "pending" })).toBe("awaiting_approval");
    expect(creatorRecipeStatus({ published: true, approvalStatus: "approved" })).toBe("published");
    expect(creatorRecipeStatus({ published: false, approvalStatus: "rejected" })).toBe("rejected");
  });

  it("9/10/11. tallies the dashboard stats in one pass", () => {
    const stats = creatorStats([
      { published: true, approvalStatus: "approved" }, // published
      { published: true, approvalStatus: "approved" }, // published
      { published: false, approvalStatus: "pending" }, // awaiting
      { published: false, approvalStatus: "rejected" }, // rejected
      { published: false, approvalStatus: "approved" }, // draft
    ]);
    expect(stats).toEqual({ published: 2, awaiting: 1, drafts: 1, rejected: 1 });
  });
});
