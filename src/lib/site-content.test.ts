import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  buildContentSnapshot: vi.fn(),
  buildSiteShellContentSnapshot: vi.fn(),
  resolveViewer: vi.fn(),
  revalidateTag: vi.fn(),
  snapshotCache: new Map<string, Promise<unknown>>(),
  cacheConfig: [] as Array<{ keyParts: string[]; options: { revalidate?: number; tags?: string[] } }>,
}));

vi.mock("@/data", () => ({
  buildContentSnapshot: mocks.buildContentSnapshot,
  buildSiteShellContentSnapshot: mocks.buildSiteShellContentSnapshot,
}));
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

import {
  buildPublicSiteShellSnapshot,
  buildSiteShellSnapshot,
  buildSiteSnapshot,
} from "@/lib/site-content";
import { revalidateContent } from "@/lib/revalidate-content";
import {
  bumpMemoryCacheVersion,
  resetMemoryCacheExternalEpochForTest,
  withMemoryCache,
} from "@/lib/memory-cache";
import { resetRedisCatalogVersionCacheForTest } from "@/lib/redis";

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
    mocks.buildSiteShellContentSnapshot.mockReset().mockResolvedValue(emptySnapshot);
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

  it("loads the public shell snapshot without touching session or resolveViewer", async () => {
    const res = await buildPublicSiteShellSnapshot();

    expect(res).toEqual(emptySnapshot);
    expect(mocks.resolveViewer).not.toHaveBeenCalled();
    expect(mocks.buildSiteShellContentSnapshot).toHaveBeenCalledTimes(1);
    expect(mocks.buildSiteShellContentSnapshot).toHaveBeenCalledWith({ accessLevel: "public" });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    resetRedisCatalogVersionCacheForTest();
    resetMemoryCacheExternalEpochForTest();
    bumpMemoryCacheVersion();
  });

  it("expires the shared snapshot when published content is revalidated", () => {
    revalidateContent();

    expect(mocks.revalidateTag).toHaveBeenCalledWith(
      "byte-public-content-snapshot",
      { expire: 0 },
    );
  });

  it("uses Redis L2 for full snapshots and evicts L1 when remote Redis catalog version advances", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_700_000_000_000);
    process.env.UPSTASH_REDIS_REST_URL = "https://redis.example.test";
    process.env.UPSTASH_REDIS_REST_TOKEN = "tok-sync";

    let remoteVersion = 1;
    const redisStore = new Map<string, string>();
    const fetchMock = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      const cmd = JSON.parse(String(init?.body)) as Array<string | number>;
      const op = String(cmd[0]);
      const key = String(cmd[1]);
      if (op === "GET") {
        if (key === "byte:cache:catalog:v") {
          return new Response(JSON.stringify({ result: String(remoteVersion) }), { status: 200 });
        }
        return new Response(JSON.stringify({ result: redisStore.get(key) ?? null }), { status: 200 });
      }
      if (op === "SET") {
        redisStore.set(key, String(cmd[2]));
        return new Response(JSON.stringify({ result: "OK" }), { status: 200 });
      }
      return new Response(JSON.stringify({ result: null }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    mocks.resolveViewer.mockResolvedValue({
      userId: null,
      accessLevel: "public",
      unlocked: false,
      via: "anonymous",
    });

    // Warm full snapshot -> populates Redis L2 key `byte:cache:v1:full:public`
    await buildSiteSnapshot();
    await Promise.resolve();
    expect(redisStore.has("byte:cache:v1:full:public")).toBe(true);

    // Warm an L1 entry and verify same remote version does not evict it
    const probeLoader = vi.fn().mockResolvedValueOnce("before-bump").mockResolvedValueOnce("after-bump");
    expect(await withMemoryCache("sync:probe", 60_000, probeLoader, { allowInTest: true })).toBe("before-bump");
    await buildSiteShellSnapshot();
    expect(await withMemoryCache("sync:probe", 60_000, probeLoader, { allowInTest: true })).toBe("before-bump");
    expect(probeLoader).toHaveBeenCalledTimes(1);

    // Public ISR shell snapshot does not issue an external no-store Redis version fetch
    // outside unstable_cache (preserves static/ISR rendering when Redis env vars are set)
    const callsBeforePublicShell = fetchMock.mock.calls.length;
    await buildPublicSiteShellSnapshot();
    expect(fetchMock).toHaveBeenCalledTimes(callsBeforePublicShell);

    // Simulate Instance A bumping Redis catalog version -> Instance B sees it after <=5s TTL and evicts L1
    remoteVersion = 2;
    vi.setSystemTime(1_700_000_005_001);
    await buildSiteShellSnapshot();

    expect(await withMemoryCache("sync:probe", 60_000, probeLoader, { allowInTest: true })).toBe("after-bump");
    expect(probeLoader).toHaveBeenCalledTimes(2);
  });
});
