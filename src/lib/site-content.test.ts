import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  buildContentSnapshot: vi.fn(),
  isGatingEnabled: vi.fn(),
  resolveViewer: vi.fn(),
  revalidateTag: vi.fn(),
  snapshotCache: new Map<string, Promise<unknown>>(),
  cacheConfig: [] as Array<{ keyParts: string[]; options: { revalidate?: number; tags?: string[] } }>,
}));

vi.mock("@/data", () => ({ buildContentSnapshot: mocks.buildContentSnapshot }));
vi.mock("@/lib/settings", () => ({ isGatingEnabled: mocks.isGatingEnabled }));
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
    mocks.isGatingEnabled.mockReset();
    mocks.resolveViewer.mockReset();
    mocks.revalidateTag.mockReset();
  });

  it("reuses the public snapshot for repeated requests", async () => {
    mocks.isGatingEnabled.mockResolvedValue(false);

    await buildSiteSnapshot();
    await buildSiteSnapshot();

    expect(mocks.buildContentSnapshot).toHaveBeenCalledTimes(1);
    expect(mocks.buildContentSnapshot).toHaveBeenCalledWith(undefined);
    expect(mocks.cacheConfig[0]).toMatchObject({
      options: { revalidate: 60, tags: ["byte-public-content-snapshot"] },
    });
  });

  it("keeps locked and unlocked club snapshots in separate cache entries", async () => {
    mocks.isGatingEnabled.mockResolvedValue(true);
    mocks.resolveViewer
      .mockResolvedValueOnce({ userId: null, unlocked: false, via: "anonymous" })
      .mockResolvedValueOnce({ userId: "member-1", unlocked: true, via: "member" });

    await buildSiteSnapshot();
    await buildSiteSnapshot();

    expect(mocks.buildContentSnapshot).toHaveBeenNthCalledWith(1, { unlocked: false });
    expect(mocks.buildContentSnapshot).toHaveBeenNthCalledWith(2, { unlocked: true });
    expect(mocks.buildContentSnapshot).toHaveBeenCalledTimes(2);
  });

  it("expires the shared snapshot when published content is revalidated", () => {
    revalidateContent();

    expect(mocks.revalidateTag).toHaveBeenCalledWith(
      "byte-public-content-snapshot",
      { expire: 0 },
    );
  });
});
