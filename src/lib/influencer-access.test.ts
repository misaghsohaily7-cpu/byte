/**
 * influencer-access.test.ts (I2) — the PURE routing, nav and status rules.
 */
import { describe, expect, it } from "vitest";

import {
  CREATOR_HOME,
  EDITOR_HOME,
  creatorRecipeStatus,
  creatorStats,
  creatorOnlyRedirect,
  isCreatorAllowedPath,
  isEditorAllowedPath,
  navModeFor,
} from "./influencer-access";

describe("I2 — nav deck selection", () => {
  it("a creator-only account gets the creator deck", () => {
    expect(navModeFor("user", true)).toBe("creator");
  });
  it("2. an editor gets the editor deck (unchanged)", () => {
    expect(navModeFor("editor")).toBe("editor");
    expect(navModeFor("staff")).toBe("editor");
    expect(navModeFor(null)).toBe("editor");
    expect(navModeFor("editor", true)).toBe("editor");
  });
  it("3. an admin gets the admin deck (unchanged)", () => {
    expect(navModeFor("admin")).toBe("admin");
    expect(navModeFor("admin", true)).toBe("admin");
  });
});

describe("creator-only routing allow-list", () => {
  it("allows the creator home + its pages", () => {
    expect(isCreatorAllowedPath(CREATOR_HOME)).toBe(true);
    expect(isCreatorAllowedPath("/admin/creator/recipes")).toBe(true);
    expect(isCreatorAllowedPath("/admin/creator/profile")).toBe(true);
  });

  it("allows recipe authoring (new + edit)", () => {
    expect(isCreatorAllowedPath("/admin/recipes/new")).toBe(true);
    expect(isCreatorAllowedPath("/admin/recipes/abc123/edit")).toBe(true);
    expect(isCreatorAllowedPath("/admin/recipes/abc123/classic/edit")).toBe(true);
  });

  it("allows editors to open thematic collections, but not creator-only accounts", () => {
    expect(isEditorAllowedPath("/admin/playlists")).toBe(true);
    expect(creatorOnlyRedirect("editor", "/admin/playlists")).toBeNull();
    expect(creatorOnlyRedirect("staff", "/admin/playlists")).toBeNull();
    expect(creatorOnlyRedirect("user", "/admin/playlists", true)).toBe(CREATOR_HOME);
  });

  it("blocks non-admins from global admin areas", () => {
    expect(creatorOnlyRedirect("user", "/admin/users", true)).toBe(CREATOR_HOME);
    expect(creatorOnlyRedirect("user", "/admin/ingredients", true)).toBe(CREATOR_HOME);
    expect(creatorOnlyRedirect("user", "/admin", true)).toBe(CREATOR_HOME);
    expect(creatorOnlyRedirect("user", "/admin/recipes", true)).toBeNull();
    expect(creatorOnlyRedirect("user", "/admin/media", true)).toBe(CREATOR_HOME);
  });

  it("keeps admin and auth routes reachable while routing editors away from admin areas", () => {
    expect(creatorOnlyRedirect("admin", "/admin/users")).toBeNull();
    expect(creatorOnlyRedirect("user", "/admin/login", true)).toBeNull();
    expect(creatorOnlyRedirect("user", "/recipes/foo", true)).toBeNull();
    expect(creatorOnlyRedirect(null, "/admin/users")).toBeNull();
    expect(creatorOnlyRedirect("editor", "/admin/users", true)).toBe(EDITOR_HOME);
  });

  it("does not redirect a creator-only account already on an allowed path", () => {
    expect(creatorOnlyRedirect("user", "/admin/creator", true)).toBeNull();
    expect(creatorOnlyRedirect("user", "/admin/recipes/new", true)).toBeNull();
    expect(creatorOnlyRedirect("user", "/admin/recipes/x/edit", true)).toBeNull();
  });

  it("routes editors to the editor workspace and creator-enabled editors to their own studio", () => {
    expect(navModeFor("user", true)).toBe("creator");
    expect(creatorOnlyRedirect("user", "/admin/users", true)).toBe(CREATOR_HOME);
    expect(creatorOnlyRedirect("user", "/admin/editor", true)).toBe(CREATOR_HOME);
    expect(creatorOnlyRedirect("user", "/admin/creator", true)).toBeNull();
    expect(creatorOnlyRedirect("editor", "/admin/users", true)).toBe(EDITOR_HOME);
    expect(creatorOnlyRedirect("editor", "/admin", false)).toBe(EDITOR_HOME);
    expect(creatorOnlyRedirect("editor", "/admin/editor", false)).toBeNull();
    expect(creatorOnlyRedirect("editor", "/admin/recipes", false)).toBeNull();
    expect(creatorOnlyRedirect("editor", "/admin/creator", true)).toBeNull();
    expect(navModeFor("editor", true)).toBe("editor");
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
