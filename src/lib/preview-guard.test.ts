import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getLiveUser: vi.fn(),
  sessionVersionMatches: vi.fn(),
  requireRecipeAuthor: vi.fn(),
}));

vi.mock("next-auth", () => ({ getServerSession: mocks.getServerSession }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/repositories/users", () => ({
  getLiveUser: mocks.getLiveUser,
  sessionVersionMatches: mocks.sessionVersionMatches,
}));
vi.mock("@/lib/admin-guard", () => ({ requireRecipeAuthor: mocks.requireRecipeAuthor }));

import { resolvePreviewViewer } from "./preview-guard";

describe("server recipe preview authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getServerSession.mockResolvedValue({ user: { id: "viewer-1", sver: 3 } });
    mocks.getLiveUser.mockResolvedValue({
      id: "viewer-1", role: "editor", creatorEnabled: false, sessionVersion: 3, isActive: true,
    });
    mocks.sessionVersionMatches.mockReturnValue(true);
    mocks.requireRecipeAuthor.mockResolvedValue({ ok: true, userId: "viewer-1", role: "editor", isCreator: false, creatorOnly: true });
  });

  it("does not query a draft owner for an anonymous or stale session", async () => {
    mocks.getServerSession.mockResolvedValueOnce(null);
    await expect(resolvePreviewViewer("draft")).resolves.toMatchObject({ access: "login", userId: null });
    expect(mocks.requireRecipeAuthor).not.toHaveBeenCalled();

    mocks.getLiveUser.mockResolvedValueOnce({
      id: "viewer-1", role: "editor", creatorEnabled: false, sessionVersion: 4, isActive: true,
    });
    mocks.sessionVersionMatches.mockReturnValueOnce(false);
    await expect(resolvePreviewViewer("draft")).resolves.toMatchObject({ access: "login", userId: null });
    expect(mocks.requireRecipeAuthor).not.toHaveBeenCalled();
  });

  it("allows an editor only after the authoritative recipe ownership guard passes", async () => {
    await expect(resolvePreviewViewer("owned-draft")).resolves.toMatchObject({ access: "allow", userId: "viewer-1" });
    expect(mocks.requireRecipeAuthor).toHaveBeenCalledWith("owned-draft");

    mocks.requireRecipeAuthor.mockResolvedValueOnce({ ok: false, res: { status: 404 } });
    await expect(resolvePreviewViewer("someone-elses-draft")).resolves.toMatchObject({ access: "not_found" });
  });

  it("keeps ordinary users out and passes creator-enabled users to the owner guard", async () => {
    mocks.getLiveUser.mockResolvedValueOnce({
      id: "viewer-1", role: "user", creatorEnabled: false, sessionVersion: 3, isActive: true,
    });
    await expect(resolvePreviewViewer("draft")).resolves.toMatchObject({ access: "forbidden" });
    expect(mocks.requireRecipeAuthor).not.toHaveBeenCalled();

    mocks.getLiveUser.mockResolvedValueOnce({
      id: "viewer-1", role: "user", creatorEnabled: true, sessionVersion: 3, isActive: true,
    });
    await expect(resolvePreviewViewer("creator-draft")).resolves.toMatchObject({ access: "allow" });
    expect(mocks.requireRecipeAuthor).toHaveBeenCalledWith("creator-draft");
  });

  it("requires admin authorization including MFA before exposing previews", async () => {
    mocks.getLiveUser.mockResolvedValueOnce({
      id: "viewer-1", role: "admin", creatorEnabled: false, sessionVersion: 3, isActive: true,
    });
    mocks.requireRecipeAuthor.mockResolvedValueOnce({ ok: false, res: { status: 428 } });
    await expect(resolvePreviewViewer("draft")).resolves.toMatchObject({ access: "forbidden", role: "admin" });
  });
});
