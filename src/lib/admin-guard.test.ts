import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  session: null as { user?: { id?: string; sver?: number; adminSessionId?: string } } | null,
  live: null as { id: string; role: string; creatorEnabled: boolean; sessionVersion: number } | null,
  recipeFindFirst: vi.fn(),
  variationFindFirst: vi.fn(),
  userFindUnique: vi.fn(),
  adminSessionFindFirst: vi.fn(),
}));

vi.mock("next-auth", () => ({ getServerSession: async () => harness.session }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/repositories/users", () => ({
  getLiveUser: async () => harness.live,
  sessionVersionMatches: (version: number | undefined, live: typeof harness.live) =>
    live !== null && (version ?? 0) === live.sessionVersion,
  isPanelRole: (role: string | null | undefined) => ["admin", "editor", "staff"].includes(role ?? ""),
  isAdminRole: (role: string | null | undefined) => role === "admin",
}));
vi.mock("@/lib/db", () => ({
  db: {
    recipe: { findFirst: harness.recipeFindFirst },
    recipeVariation: { findFirst: harness.variationFindFirst },
    user: { findUnique: harness.userFindUnique },
    adminSession: { findFirst: harness.adminSessionFindFirst },
  },
}));

import {
  requireAdmin,
  requirePanel,
  requirePanelOrCreator,
  requireRecipeAuthor,
  requireVariationAuthor,
} from "@/lib/admin-guard";

function signIn(role: string, sessionVersion = 4, tokenVersion = sessionVersion, creatorEnabled = false) {
  harness.session = { user: { id: "viewer-1", sver: tokenVersion, adminSessionId: "session-1" } };
  harness.live = { id: "viewer-1", role, creatorEnabled, sessionVersion };
}

describe("live role and ownership guards", () => {
  beforeEach(() => {
    harness.session = null;
    harness.live = null;
    harness.recipeFindFirst.mockReset();
    harness.variationFindFirst.mockReset();
    harness.userFindUnique.mockReset().mockResolvedValue({ role: "admin", adminMfaEnabledAt: new Date() });
    harness.adminSessionFindFirst.mockReset().mockResolvedValue({ id: "session-1", mfaVerifiedAt: new Date() });
  });

  it("rejects guests, inactive accounts, stale sessions, and plain readers from panel APIs", async () => {
    const guest = await requirePanel();
    expect(guest.ok).toBe(false);
    if (!guest.ok) expect(guest.res.status).toBe(401);

    harness.session = { user: { id: "viewer-1", sver: 4 } };
    harness.live = null;
    const inactive = await requirePanel();
    expect(inactive.ok).toBe(false);
    if (!inactive.ok) expect(inactive.res.status).toBe(403);

    signIn("editor", 5, 4);
    expect((await requirePanel()).ok).toBe(false);

    signIn("user");
    const reader = await requirePanel();
    expect(reader.ok).toBe(false);
    if (!reader.ok) expect(reader.res.status).toBe(403);
  });

  it.each(["admin", "editor", "staff"])("allows %s only the intended admin surface", async (role) => {
    signIn(role);
    expect((await requirePanel()).ok).toBe(role === "admin");
    const userManagement = await requireAdmin();
    expect(userManagement.ok).toBe(role === "admin");
  });

  it("gives creator-enabled users the creator API entry point, not general panel APIs", async () => {
    signIn("user", 4, 4, true);
    expect((await requirePanel()).ok).toBe(false);
    expect((await requirePanelOrCreator()).ok).toBe(true);
  });

  it("allows a creator-only user to access only their recipe and variation records", async () => {
    signIn("user", 4, 4, true);
    harness.recipeFindFirst.mockResolvedValueOnce({ authorId: "viewer-1" });
    expect((await requireRecipeAuthor("owned-slug")).ok).toBe(true);

    harness.recipeFindFirst.mockResolvedValueOnce({ authorId: "someone-else" });
    const foreignRecipe = await requireRecipeAuthor("foreign-slug");
    expect(foreignRecipe.ok).toBe(false);
    if (!foreignRecipe.ok) expect(foreignRecipe.res.status).toBe(404);

    harness.variationFindFirst.mockResolvedValueOnce(null);
    const foreignVariation = await requireVariationAuthor("foreign-variation-id");
    expect(foreignVariation.ok).toBe(false);
    if (!foreignVariation.ok) expect(foreignVariation.res.status).toBe(404);
  });

  it("lets an editor access only their authored recipe", async () => {
    signIn("editor");
    harness.recipeFindFirst.mockResolvedValueOnce({ authorId: "viewer-1" });
    const recipe = await requireRecipeAuthor("owned-recipe");
    expect(recipe.ok && recipe.creatorOnly).toBe(true);
    harness.variationFindFirst.mockResolvedValueOnce({ id: "owned-variation" });
    const variation = await requireVariationAuthor("owned-variation");
    expect(variation.ok && variation.creatorOnly).toBe(true);
    harness.recipeFindFirst.mockResolvedValueOnce({ authorId: "other-user" });
    const foreign = await requireRecipeAuthor("foreign-recipe");
    expect(foreign.ok).toBe(false);
    if (!foreign.ok) expect(foreign.res.status).toBe(404);
  });

  it("keeps creator features separate while scoping an editor's recipe access", async () => {
    signIn("editor", 4, 4, true);
    expect((await requirePanel()).ok).toBe(false);
    const entry = await requirePanelOrCreator();
    expect(entry.ok && entry.isCreator).toBe(true);
    expect(entry.ok && entry.creatorOnly).toBe(true);
    harness.recipeFindFirst.mockResolvedValueOnce({ authorId: "viewer-1" });
    const recipe = await requireRecipeAuthor("own-recipe");
    expect(recipe.ok && recipe.creatorOnly).toBe(true);
  });

  it("lets admins manage any recipe without an ownership query", async () => {
    signIn("admin");
    expect((await requireRecipeAuthor("any-recipe")).ok).toBe(true);
    expect((await requireVariationAuthor("any-variation")).ok).toBe(true);
    expect(harness.recipeFindFirst).not.toHaveBeenCalled();
    expect(harness.variationFindFirst).not.toHaveBeenCalled();
  });

  it("allows admins who opted out of MFA when their admin session is active", async () => {
    signIn("admin");
    harness.userFindUnique.mockResolvedValueOnce({ role: "admin", adminMfaEnabledAt: null });
    const allowed = await requireVariationAuthor("any-variation");
    expect(allowed.ok).toBe(true);
    expect(harness.variationFindFirst).not.toHaveBeenCalled();
  });

  it("allows MFA opt-out but requires verification when MFA is enabled", async () => {
    signIn("admin");
    harness.userFindUnique.mockResolvedValueOnce({ role: "admin", adminMfaEnabledAt: null });
    const unenrolled = await requireAdmin();
    expect(unenrolled.ok).toBe(true);

    harness.adminSessionFindFirst.mockResolvedValueOnce({ id: "session-1", mfaVerifiedAt: null });
    harness.adminSessionFindFirst.mockResolvedValueOnce(null);
    const unverified = await requireAdmin();
    expect(unverified.ok).toBe(false);
    if (!unverified.ok) expect(unverified.res.status).toBe(428);

    const missingSession = await requireAdmin();
    expect(missingSession.ok).toBe(false);
    if (!missingSession.ok) expect(missingSession.res.status).toBe(428);
  });
});
