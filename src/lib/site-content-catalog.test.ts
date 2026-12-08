import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  buildContentSnapshot: vi.fn(),
  buildCatalogContentSnapshot: vi.fn(),
  buildSiteShellContentSnapshot: vi.fn(),
  getPublicRecipeWithIngredients: vi.fn(),
  getPublicArticleForAccess: vi.fn(),
  resolveViewer: vi.fn(),
  snapshotCache: new Map<string, Promise<unknown>>(),
  cacheConfigs: [] as Array<{ keyParts: string[]; options: { revalidate?: number; tags?: string[] } }>,
}));

vi.mock("@/data", () => ({
  buildContentSnapshot: mocks.buildContentSnapshot,
  buildCatalogContentSnapshot: mocks.buildCatalogContentSnapshot,
  buildSiteShellContentSnapshot: mocks.buildSiteShellContentSnapshot,
  getPublicRecipeWithIngredients: mocks.getPublicRecipeWithIngredients,
  getPublicArticleForAccess: mocks.getPublicArticleForAccess,
}));
vi.mock("@/lib/membership", () => ({ resolveViewer: mocks.resolveViewer }));
vi.mock("next/cache", () => ({
  unstable_cache: (
    callback: (...args: unknown[]) => Promise<unknown>,
    keyParts: string[],
    options: { revalidate?: number; tags?: string[] },
  ) => {
    mocks.cacheConfigs.push({ keyParts, options });
    return async (...args: unknown[]) => {
      const key = JSON.stringify([keyParts, args]);
      let pending = mocks.snapshotCache.get(key);
      if (!pending) {
        pending = callback(...args);
        mocks.snapshotCache.set(key, pending);
      }
      return pending;
    };
  },
}));

import {
  buildSiteCatalogSnapshot,
  buildSiteShellSnapshot,
  getSiteArticle,
  getSiteRecipeBundle,
} from "@/lib/site-content";

const emptyCatalog = {
  verticals: [],
  ingredients: [],
  tags: [],
  recipes: [],
  articles: [],
  products: [],
  playlists: [],
};

describe("site catalog & single-entity cached loaders", () => {
  beforeEach(() => {
    mocks.snapshotCache.clear();
    mocks.buildCatalogContentSnapshot.mockReset();
    mocks.buildSiteShellContentSnapshot.mockReset();
    mocks.getPublicRecipeWithIngredients.mockReset();
    mocks.getPublicArticleForAccess.mockReset();
    mocks.resolveViewer.mockReset();
  });

  it("caches buildSiteShellSnapshot separately by access level", async () => {
    mocks.buildSiteShellContentSnapshot.mockImplementation(
      async ({ accessLevel }: { accessLevel: string }) => ({
        ...emptyCatalog,
        recipes: [{ slug: `shell-${accessLevel}` }],
      }),
    );
    mocks.resolveViewer
      .mockResolvedValueOnce({ accessLevel: "public" })
      .mockResolvedValueOnce({ accessLevel: "public" })
      .mockResolvedValueOnce({ accessLevel: "pro" });

    const s1 = await buildSiteShellSnapshot();
    const s2 = await buildSiteShellSnapshot();
    const sPro = await buildSiteShellSnapshot();

    expect(s1.recipes[0].slug).toBe("shell-public");
    expect(s2.recipes[0].slug).toBe("shell-public");
    expect(sPro.recipes[0].slug).toBe("shell-pro");
    expect(mocks.buildSiteShellContentSnapshot).toHaveBeenCalledTimes(2);
  });

  it("caches buildSiteCatalogSnapshot separately by access level with public snapshot tag", async () => {
    mocks.buildCatalogContentSnapshot.mockImplementation(
      async ({ accessLevel }: { accessLevel: string }) => ({
        ...emptyCatalog,
        recipes: [{ slug: `r-${accessLevel}` }],
      }),
    );
    mocks.resolveViewer
      .mockResolvedValueOnce({ accessLevel: "public" })
      .mockResolvedValueOnce({ accessLevel: "public" })
      .mockResolvedValueOnce({ accessLevel: "club" });

    const pub1 = await buildSiteCatalogSnapshot();
    const pub2 = await buildSiteCatalogSnapshot();
    const club = await buildSiteCatalogSnapshot();

    expect(pub1.recipes[0].slug).toBe("r-public");
    expect(pub2.recipes[0].slug).toBe("r-public");
    expect(club.recipes[0].slug).toBe("r-club");
    expect(mocks.buildCatalogContentSnapshot).toHaveBeenCalledTimes(2);
    expect(
      mocks.cacheConfigs.find((c) => c.keyParts[0] === "byte-tiered-catalog-snapshot-v1")?.options,
    ).toMatchObject({ revalidate: 60, tags: ["byte-public-content-snapshot"] });
  });

  it("caches getSiteRecipeBundle and getSiteArticle by slug and tier without cross-tier leakage", async () => {
    mocks.getPublicRecipeWithIngredients.mockImplementation(
      async (slug: string, accessLevel: string) => ({
        recipe: { slug, content_locked: accessLevel === "public" ? true : undefined },
        ingredients: [],
        vertical: null,
      }),
    );
    mocks.getPublicArticleForAccess.mockImplementation(
      async (slug: string, accessLevel: string) => ({
        slug,
        body_fa: accessLevel === "pro" ? [{ type: "paragraph", text: "PRO_ONLY" }] : [],
      }),
    );

    mocks.resolveViewer
      .mockResolvedValueOnce({ accessLevel: "public" })
      .mockResolvedValueOnce({ accessLevel: "pro" })
      .mockResolvedValueOnce({ accessLevel: "public" })
      .mockResolvedValueOnce({ accessLevel: "pro" });

    const pubRecipe = await getSiteRecipeBundle("sourdough");
    const proRecipe = await getSiteRecipeBundle("sourdough");
    const pubArticle = await getSiteArticle("ferment-guide");
    const proArticle = await getSiteArticle("ferment-guide");

    expect(pubRecipe?.recipe.content_locked).toBe(true);
    expect(proRecipe?.recipe.content_locked).toBeUndefined();
    expect(pubArticle?.body_fa).toEqual([]);
    expect(proArticle?.body_fa).toHaveLength(1);
    expect(mocks.getPublicRecipeWithIngredients).toHaveBeenCalledTimes(2);
    expect(mocks.getPublicArticleForAccess).toHaveBeenCalledTimes(2);
  });
});
