/**
 * BYTE — site content snapshot builder (R5b Phase 3).
 *
 * THE ONE snapshot entry for every (site)-chrome surface (layout,
 * not-found boundary, future shells). Gating rule lives HERE so no
 * surface can accidentally embed a raw (un-sanitized) content graph:
 *
 *   gating OFF (default) → pre-Club snapshot, byte-identical, no
 *   session read, ISR untouched.
 *
 *   gating ON → viewer-resolved snapshot: server-side authorization
 *   strips pro step bodies / pro notes from the payload for
 *   non-members BEFORE anything reaches the browser.
 */
import {
  buildCatalogContentSnapshot,
  buildContentSnapshot,
  buildSiteShellContentSnapshot,
  getPublicArticleForAccess,
  getPublicRecipeWithIngredients,
  type ContentSnapshot,
} from "@/data";
import { resolveViewer, type Viewer } from "@/lib/membership";
import type { Article, ContentAccessLevel, Ingredient, RecipeFamily, Vertical } from "@/data/types";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { PUBLIC_CONTENT_SNAPSHOT_TAG } from "@/lib/cache-tags";
import { syncMemoryCacheExternalEpoch, withMemoryCache } from "@/lib/memory-cache";
import {
  getCachedRedisCatalogVersion,
  isRedisConfigured,
  withCatalogRedisCache,
} from "@/lib/redis";

type SnapshotAccess = ContentAccessLevel;

const MEMORY_TTL_MS = 120_000;
const inflightSnapshots = new Map<SnapshotAccess, Promise<ContentSnapshot>>();
const inflightCatalogSnapshots = new Map<SnapshotAccess, Promise<ContentSnapshot>>();
const inflightShellSnapshots = new Map<SnapshotAccess, Promise<ContentSnapshot>>();

function buildCoalescedSnapshot(access: SnapshotAccess): Promise<ContentSnapshot> {
  const existing = inflightSnapshots.get(access);
  if (existing) return existing;
  const pending = buildContentSnapshot({ accessLevel: access }).finally(() => {
    inflightSnapshots.delete(access);
  });
  inflightSnapshots.set(access, pending);
  return pending;
}

function buildCoalescedCatalogSnapshot(access: SnapshotAccess): Promise<ContentSnapshot> {
  const existing = inflightCatalogSnapshots.get(access);
  if (existing) return existing;
  const pending = buildCatalogContentSnapshot({ accessLevel: access }).finally(() => {
    inflightCatalogSnapshots.delete(access);
  });
  inflightCatalogSnapshots.set(access, pending);
  return pending;
}

function buildCoalescedShellSnapshot(access: SnapshotAccess): Promise<ContentSnapshot> {
  const existing = inflightShellSnapshots.get(access);
  if (existing) return existing;
  const pending = buildSiteShellContentSnapshot({ accessLevel: access }).finally(() => {
    inflightShellSnapshots.delete(access);
  });
  inflightShellSnapshots.set(access, pending);
  return pending;
}

/**
 * Reuse the public catalog snapshot across requests. Club snapshots are keyed
 * by access level so the unlocked payload can never be returned to a locked
 * viewer; the snapshot itself contains no viewer-specific account data.
 */
const getCachedSnapshot = unstable_cache(
  async (access: SnapshotAccess): Promise<ContentSnapshot> =>
    withCatalogRedisCache(`full:${access}`, 60, () => buildCoalescedSnapshot(access)),
  ["byte-tiered-content-snapshot-v2"],
  { revalidate: 60, tags: [PUBLIC_CONTENT_SNAPSHOT_TAG] },
);

const getCachedCatalogSnapshot = unstable_cache(
  async (access: SnapshotAccess): Promise<ContentSnapshot> =>
    withCatalogRedisCache(`catalog:${access}`, 60, () => buildCoalescedCatalogSnapshot(access)),
  ["byte-tiered-catalog-snapshot-v1"],
  { revalidate: 60, tags: [PUBLIC_CONTENT_SNAPSHOT_TAG] },
);

const getCachedShellSnapshot = unstable_cache(
  async (access: SnapshotAccess): Promise<ContentSnapshot> =>
    withCatalogRedisCache(`shell:${access}`, 60, () => buildCoalescedShellSnapshot(access)),
  ["byte-tiered-shell-snapshot-v1"],
  { revalidate: 60, tags: [PUBLIC_CONTENT_SNAPSHOT_TAG] },
);

const getCachedRecipeDetail = unstable_cache(
  async (
    slug: string,
    access: SnapshotAccess,
  ): Promise<{ recipe: RecipeFamily; ingredients: Ingredient[]; vertical: Vertical | null } | null> =>
    withCatalogRedisCache(`recipe:${access}:${slug}`, 60, () =>
      getPublicRecipeWithIngredients(slug, access),
    ),
  ["byte-recipe-detail-v1"],
  { revalidate: 60, tags: [PUBLIC_CONTENT_SNAPSHOT_TAG] },
);

const getCachedArticleDetail = unstable_cache(
  async (slug: string, access: SnapshotAccess): Promise<Article | null> =>
    withCatalogRedisCache(`article:${access}:${slug}`, 60, () =>
      getPublicArticleForAccess(slug, access),
    ),
  ["byte-article-detail-v1"],
  { revalidate: 60, tags: [PUBLIC_CONTENT_SNAPSHOT_TAG] },
);

async function withSyncedMemoryCache<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
): Promise<T> {
  if (isRedisConfigured()) {
    syncMemoryCacheExternalEpoch(await getCachedRedisCatalogVersion());
  }
  return withMemoryCache(key, ttlMs, loader);
}

async function buildSiteSnapshotForRender(): Promise<ContentSnapshot> {
  const viewer = await resolveViewer();
  return withSyncedMemoryCache(`full:${viewer.accessLevel}`, MEMORY_TTL_MS, () =>
    getCachedSnapshot(viewer.accessLevel),
  );
}

async function buildSiteCatalogSnapshotForRender(): Promise<ContentSnapshot> {
  const viewer = await resolveViewer();
  return withSyncedMemoryCache(`catalog:${viewer.accessLevel}`, MEMORY_TTL_MS, () =>
    getCachedCatalogSnapshot(viewer.accessLevel),
  );
}

async function buildSiteShellSnapshotForRender(): Promise<ContentSnapshot> {
  const viewer = await resolveViewer();
  return withSyncedMemoryCache(`shell:${viewer.accessLevel}`, MEMORY_TTL_MS, () =>
    getCachedShellSnapshot(viewer.accessLevel),
  );
}

/**
 * Keep public shell renders free of `fetch(..., { cache: "no-store" })` calls
 * outside `unstable_cache` so Next.js ISR routes (`/`, `/tags/[slug]`, `/worlds/[slug]`)
 * stay statically cacheable even when Redis env vars are configured.
 * `getCachedShellSnapshot` already coordinates Redis L2 inside `unstable_cache`
 * (`revalidate: 60`, `PUBLIC_CONTENT_SNAPSHOT_TAG`).
 */
async function buildPublicSiteShellSnapshotForRender(): Promise<ContentSnapshot> {
  return withMemoryCache("shell:public", MEMORY_TTL_MS, () =>
    getCachedShellSnapshot("public"),
  );
}

/** Share the same access-resolved snapshot between layout and page in a render. */
export const buildSiteSnapshot = cache(buildSiteSnapshotForRender);

/** Slim shell snapshot (zero FormulaItem / Ingredient reads) for viewer-resolved renders. */
export const buildSiteShellSnapshot = cache(buildSiteShellSnapshotForRender);

/** Public-only slim shell snapshot (no session/headers read) so `(site)` routes preserve ISR. */
export const buildPublicSiteShellSnapshot = cache(buildPublicSiteShellSnapshotForRender);

/** Lightweight catalog snapshot (<2 MB Data Cache limit) for /recipes and /search. */
export const buildSiteCatalogSnapshot = cache(buildSiteCatalogSnapshotForRender);

/** Access-resolved single recipe + its referenced ingredients (cached by slug & tier). */
export const getSiteRecipeBundle = cache(async (slug: string) => {
  const viewer = await resolveViewer();
  return withSyncedMemoryCache(`recipe:${viewer.accessLevel}:${slug}`, MEMORY_TTL_MS, () =>
    getCachedRecipeDetail(slug, viewer.accessLevel),
  );
});

/** Access-resolved single article (cached by slug & tier). */
export const getSiteArticle = cache(async (slug: string) => {
  const viewer = await resolveViewer();
  return withSyncedMemoryCache(`article:${viewer.accessLevel}:${slug}`, MEMORY_TTL_MS, () =>
    getCachedArticleDetail(slug, viewer.accessLevel),
  );
});

export type { Viewer };
