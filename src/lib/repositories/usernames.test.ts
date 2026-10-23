import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  findUser: vi.fn(),
  findRecipes: vi.fn(),
  findArticles: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    user: { findFirst: harness.findUser },
    recipe: { findMany: harness.findRecipes },
    article: { findMany: harness.findArticles },
  },
}));

import { getPublicMemberProfile } from "./usernames";

describe("public member projection", () => {
  beforeEach(() => {
    harness.findUser.mockReset().mockResolvedValue({
      id: "internal-user-id",
      username: "byte_chef",
      name: "BYTE Chef",
      avatar: null,
      bioFa: "دربارهٔ من",
      bioEn: "About me",
    });
    harness.findRecipes.mockReset().mockResolvedValue([{ slug: "bread", titleFa: "نان", titleEn: "Bread" }]);
    harness.findArticles.mockReset().mockResolvedValue([{ slug: "story", titleFa: "قصه", titleEn: "Story" }]);
  });

  it("returns only public profile fields and published contributions", async () => {
    const profile = await getPublicMemberProfile("byte_chef");

    expect(profile).toEqual({
      username: "byte_chef",
      name: "BYTE Chef",
      avatar: null,
      bioFa: "دربارهٔ من",
      bioEn: "About me",
      recipes: [{ slug: "bread", titleFa: "نان", titleEn: "Bread" }],
      articles: [{ slug: "story", titleFa: "قصه", titleEn: "Story" }],
    });
    expect(profile).not.toHaveProperty("id");
    expect(profile).not.toHaveProperty("email");
    expect(harness.findUser).toHaveBeenCalledWith({
      where: { username: "byte_chef", isActive: true },
      select: { id: true, username: true, name: true, avatar: true, bioFa: true, bioEn: true },
    });
    expect(harness.findRecipes.mock.calls[0][0].where).toMatchObject({
      published: true,
      approvalStatus: "approved",
      variations: { some: { published: true } },
    });
    expect(harness.findArticles.mock.calls[0][0].where).toMatchObject({
      published: true,
    });
  });

  it("does not expose inactive accounts", async () => {
    harness.findUser.mockResolvedValue(null);
    await expect(getPublicMemberProfile("inactive_user")).resolves.toBeNull();
    expect(harness.findRecipes).not.toHaveBeenCalled();
    expect(harness.findArticles).not.toHaveBeenCalled();
  });
});
