import { LegacyApp } from "@/components/system/legacy-app";

/**
 * [...legacy] — R2 strangler-fig catch-all.
 * Serves every screen that has not migrated to a real server route yet
 * (Batches B–D): /log, /log/:slug, /tags/:slug, /tools, /tools/dough,
 * /shop, /search, /favorites, /about, /contact, /login, /register, /me,
 * /recipes/:slug/:variation (until Batch B) and the construction page.
 * URLs are REAL paths (no hash) — BrowserRouter inside reads
 * window.location, so a reload re-renders the same screen.
 * This file shrinks batch-by-batch and dies in Batch D.
 */
export default function LegacyCatchAllPage() {
  return <LegacyApp />;
}
