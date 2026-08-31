import { LegacyApp } from "@/components/system/legacy-app";

/**
 * [...legacy] — R2 strangler-fig catch-all.
 * Serves every screen that has not migrated to a real server route yet
 * (Batches C–D): /log, /tools, /tools/dough, /shop, /search, /favorites,
 * /about, /contact, /login, /register, /me and the construction page.
 * URLs are REAL paths (no hash) — the router singleton inside reads
 * what Next pushes, so a reload re-renders the same screen.
 * This file shrinks batch-by-batch and dies in Batch D.
 */
export default function LegacyCatchAllPage() {
  return <LegacyApp />;
}
