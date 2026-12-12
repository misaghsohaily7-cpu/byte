import { revalidatePath, revalidateTag } from "next/cache";
import { PUBLIC_CONTENT_SNAPSHOT_TAG } from "@/lib/cache-tags";
import { bumpMemoryCacheVersion } from "@/lib/memory-cache";
import { bumpRedisCatalogVersion } from "@/lib/redis";

/**
 * REVALIDATE-ON-PUBLISH ENGINE (R4a) — replaces the R3-M placeholder.
 *
 * Owner propagation rule: "Publish flow must auto-propagate: listing,
 * vertical page, tag pages, related sections, sitemap — no manual rebuild
 * buttons."
 *
 * Design decision (documented in worklog Task 36): ANY publish/unpublish
 * purges the FULL content surface in one deterministic sweep, using the
 * dynamic-route form so every detail page of a kind is invalidated without
 * enumerating slugs:
 *   /  ·  /recipes  ·  /recipes/[slug]  ·  /recipes/[slug]/[variation]
 *   /log  ·  /log/[slug]  ·  /playlists  ·  /playlists/[slug]
 *   /shop  ·  /shop/[slug]
 *   /tags/<slug> for the tags passed in scope  ·  /sitemap.xml
 *
 * Why full-sweep instead of minimal per-slug paths: related sections cross
 * all three models (a recipe page shows article+product chips), verticals
 * surface through the recipes list, and the (site) layout snapshot is part
 * of every baked route — a full sweep is the ONLY guarantee that nothing
 * stale survives. Private-site scale makes the cost trivial (~10 cache
 * invalidations per publish, no DB round-trips).
 *
 * R4b editors call this after EVERY successful publish-state write; the
 * /api/admin/revalidate endpoint exposes it to staff sessions + the
 * REVALIDATE_SECRET script path.
 */

export type RevalidateType = "recipe" | "article" | "product";

export type RevalidateScope = {
  /** tag slugs affected by the change — their /tags/<slug> pages get purged */
  tags?: string[];
};

const REDIS_VERSION_DEBOUNCE_MS = 2_000;
let lastRedisCatalogBumpAt = 0;

function bumpCachesOnPublish(fullCatalog = true) {
  bumpMemoryCacheVersion();
  if (!fullCatalog) return;
  const now = Date.now();
  if (now - lastRedisCatalogBumpAt >= REDIS_VERSION_DEBOUNCE_MS) {
    lastRedisCatalogBumpAt = now;
    void bumpRedisCatalogVersion();
  }
}

/** Purge the full content surface. Returns the touched paths (for audit). */
export function revalidateContent(scope: RevalidateScope = {}): string[] {
  const touched: string[] = [];

  // Published content changes must expire the shared layout snapshot too.
  revalidateTag(PUBLIC_CONTENT_SNAPSHOT_TAG, { expire: 0 });
  bumpCachesOnPublish(true);

  const purge = (path: string) => {
    revalidatePath(path);
    touched.push(path);
  };
  // dynamic-route form: invalidates EVERY concrete page under the segment
  const purgeAll = (path: string) => {
    revalidatePath(path, "page");
    touched.push(`${path}#all`);
  };

  // listings + home
  purge("/");
  purge("/recipes");
  purge("/ingredients");
  purge("/videos");
  purge("/log");
  purge("/playlists");
  purge("/shop");
  purge("/partners"); // PHASE 3A — partner directory

  // detail routes (all) — covers fresh slugs + related sections everywhere
  purgeAll("/recipes/[slug]");
  purgeAll("/recipes/[slug]/[variation]");
  purgeAll("/log/[slug]");
  purgeAll("/playlists/[slug]");
  purgeAll("/worlds/[slug]");
  purgeAll("/shop/[slug]");
  // C1 — author profile pages (badges change on content writes; profiles
  // change on profile edits — one sweep covers both)
  purgeAll("/writers/[slug]");
  // PHASE 3A — partner profile pages (content + status changes)
  purgeAll("/partners/[slug]");

  // tag pages (open registry — no fixed route enumeration by design)
  for (const slug of scope.tags ?? []) {
    if (slug) purge(`/tags/${slug}`);
  }

  // sitemap regeneration on next request
  purge("/sitemap.xml");

  return touched;
}

/**
 * Rail F1 — TARGETED self-scope for editor AUTOSAVES.
 *
 * The 15s draft autosave hit revalidateContent()'s full sweep (~15
 * invalidations per save — 40 full sweeps during a 10-minute typing
 * session) for a draft nobody can see yet. This helper purges ONLY the
 * recipe's own concrete paths (detail + variation pages + sitemap); the
 * listing/home/tag surfaces stay on their ISR `revalidate = 60` fallback,
 * which also covers the rare published-recipe title/listing drift. Slug
 * changes must ride the EXPLICIT save (full sweep) — the autosave path
 * never re-enumerates crossing surfaces that lists depend on.
 */
export function revalidateRecipeSelf(
  slug: string,
  variationSlugs: string[] = [],
): string[] {
  const touched: string[] = [];
  const purge = (path: string) => {
    revalidatePath(path);
    touched.push(path);
  };
  if (slug) {
    purge(`/recipes/${slug}`);
    for (const v of variationSlugs) {
      if (v) purge(`/recipes/${slug}/${v}`);
    }
  }
  purge("/sitemap.xml");
  bumpCachesOnPublish(false);
  return touched;
}

/**
 * Targeted single-item invalidation to avoid full-site cache stampedes
 * under high editor concurrency.
 */
export function revalidateContentItem(input: {
  type: RevalidateType;
  slug: string;
  variationSlugs?: string[];
  tags?: string[];
}): string[] {
  const touched: string[] = [];
  const purge = (path: string) => {
    revalidatePath(path);
    touched.push(path);
  };

  if (input.type === "recipe") {
    purge("/recipes");
    purge(`/recipes/${input.slug}`);
    for (const v of input.variationSlugs ?? []) {
      if (v) purge(`/recipes/${input.slug}/${v}`);
    }
  } else if (input.type === "article") {
    purge("/log");
    purge(`/log/${input.slug}`);
  } else if (input.type === "product") {
    purge("/shop");
    purge(`/shop/${input.slug}`);
  }

  for (const tag of input.tags ?? []) {
    if (tag) purge(`/tags/${tag}`);
  }

  revalidateTag(PUBLIC_CONTENT_SNAPSHOT_TAG, { expire: 0 });
  bumpCachesOnPublish(true);
  return touched;
}
