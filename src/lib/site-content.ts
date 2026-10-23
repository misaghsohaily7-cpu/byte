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
import { buildContentSnapshot, type ContentSnapshot } from "@/data";
import { isGatingEnabled } from "@/lib/settings";
import { resolveViewer, type Viewer } from "@/lib/membership";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { PUBLIC_CONTENT_SNAPSHOT_TAG } from "@/lib/cache-tags";

type SnapshotAccess = "public" | "locked" | "unlocked";

/**
 * Reuse the public catalog snapshot across requests. Club snapshots are keyed
 * by access level so the unlocked payload can never be returned to a locked
 * viewer; the snapshot itself contains no viewer-specific account data.
 */
const getCachedSnapshot = unstable_cache(
  async (access: SnapshotAccess): Promise<ContentSnapshot> =>
    buildContentSnapshot(
      access === "public" ? undefined : { unlocked: access === "unlocked" },
    ),
  ["byte-public-content-snapshot-v1"],
  { revalidate: 60, tags: [PUBLIC_CONTENT_SNAPSHOT_TAG] },
);

async function buildSiteSnapshotForRender(): Promise<ContentSnapshot> {
  if (!(await isGatingEnabled())) {
    return getCachedSnapshot("public");
  }
  const viewer = await resolveViewer();
  return getCachedSnapshot(viewer.unlocked ? "unlocked" : "locked");
}

/** Share the same access-resolved snapshot between layout and page in a render. */
export const buildSiteSnapshot = cache(buildSiteSnapshotForRender);

export type { Viewer };
