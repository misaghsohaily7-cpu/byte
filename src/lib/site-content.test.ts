import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  buildContentSnapshot: vi.fn(),
  resolveViewer: vi.fn(),
  revalidateTag: vi.fn(),
  snapshotCache: new Map<string, Promise<unknown>>(),
  cacheConfig: [] as Array<{ keyParts: string[]; options: { revalidate?: number; tags?: string[] } }>,
}));

vi.mock("@/data", () => ({ buildContentSnapshot: mocks.buildContentSnapshot }));
vi.mock("@/lib/membership", () => ({ resolveViewer: mocks.resolveViewer }));
vi.mock("next/cache", () => ({
  unstable_cache: (
    callback: (access: string) => Promise<unknown>,
    keyParts: string[],
    options: { revalidate?: number; tags?: string[] },
  ) => {
    mocks.cacheConfig.push({ keyParts, options });
    return async (access: string) => {
      const key = JSON.stringify([keyParts, access]);
      let pending = mocks.snapshotCache.get(key);
      if (!pending) {
        pending = callback(access);
        mocks.snapshotCache.set(key, pending);
      }
      return pending;
    };
  },
  revalidatePath: vi.fn(),
  revalidateTag: mocks.revalidateTag,
}));

import { buildSiteSnapshot } from "@/lib/site-content";
import { revalidateContent } from "@/lib/revalidate-content";

const emptySnapshot = {
  verticals: [],
  ingredients: [],
  tags: [],
  recipes: [],
  articles: [],
  products: [],
  playlists: [],
};

describe("public site snapshot cache", () => {
  beforeEach(() => {
    mocks.snapshotCache.clear();
    mocks.buildContentSnapshot.mockReset().mockResolvedValue(emptySnapshot);
    mocks.resolveViewer.mockReset();
    mocks.revalidateTag.mockReset();
  });

  it("reuses the public snapshot for repeated requests", async () => {
    mocks.resolveViewer.mockResolvedValue({ userId: null, accessLevel: "public", unlocked: false, via: "anonymous" });

    await buildSiteSnapshot();
    await buildSiteSnapshot();

    expect(mocks.buildContentSnapshot).toHaveBeenCalledTimes(1);
    expect(mocks.buildContentSnapshot).toHaveBeenCalledWith({ accessLevel: "public" });
    expect(mocks.cacheConfig[0]).toMatchObject({
      options: { revalidate: 60, tags: ["byte-public-content-snapshot"] },
    });
  });

  it("keeps each access tier in a separate cache entry", async () => {
    mocks.resolveViewer
      .mockResolvedValueOnce({ userId: null, accessLevel: "public", unlocked: false, via: "anonymous" })
      .mockResolvedValueOnce({ userId: "member-1", accessLevel: "club", unlocked: true, via: "member" })
      .mockResolvedValueOnce({ userId: "pro-1", accessLevel: "pro", unlocked: true, via: "member" });

    await buildSiteSnapshot();
    await buildSiteSnapshot();
    await buildSiteSnapshot();

    expect(mocks.buildContentSnapshot).toHaveBeenNthCalledWith(1, { accessLevel: "public" });
    expect(mocks.buildContentSnapshot).toHaveBeenNthCalledWith(2, { accessLevel: "club" });
    expect(mocks.buildContentSnapshot).toHaveBeenNthCalledWith(3, { accessLevel: "pro" });
    expect(mocks.buildContentSnapshot).toHaveBeenCalledTimes(3);
  });

  it("never reuses a warmed member snapshot for a guest after logout or expiry", async () => {
    const byTier = {
      public: { ...emptySnapshot, marker: "PUBLIC_ONLY" },
      club: { ...emptySnapshot, marker: "CLUB_ONLY" },
      pro: { ...emptySnapshot, marker: "PRO_ONLY" },
    };
    mocks.buildContentSnapshot.mockImplementation(async ({ accessLevel }: { accessLevel: keyof typeof byTier }) => byTier[accessLevel]);
    mocks.resolveViewer
      .mockResolvedValueOnce({ userId: "club-user", accessLevel: "club", unlocked: true, via: "member" })
      .mockResolvedValueOnce({ userId: null, accessLevel: "public", unlocked: false, via: "anonymous" }) // logout
      .mockResolvedValueOnce({ userId: "pro-user", accessLevel: "pro", unlocked: true, via: "member" })
      .mockResolvedValueOnce({ userId: null, accessLevel: "public", unlocked: false, via: "anonymous" }) // expiry
      .mockResolvedValueOnce({ userId: "club-user", accessLevel: "club", unlocked: true, via: "member" });

    const sequence = await Promise.all([
      buildSiteSnapshot(), buildSiteSnapshot(), buildSiteSnapshot(), buildSiteSnapshot(), buildSiteSnapshot(),
    ]);

    const markers = sequence.map((snapshot) => (snapshot as unknown as { marker: string }).marker);
    expect(markers).toEqual(["CLUB_ONLY", "PUBLIC_ONLY", "PRO_ONLY", "PUBLIC_ONLY", "CLUB_ONLY"]);
    expect(mocks.buildContentSnapshot).toHaveBeenCalledTimes(3);
  });

  it("expires the shared snapshot when published content is revalidated", () => {
    revalidateContent();

    expect(mocks.revalidateTag).toHaveBeenCalledWith(
      "byte-public-content-snapshot",
      { expire: 0 },
    );
  });
});
