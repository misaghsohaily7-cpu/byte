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
import { resolveViewer, type Viewer } from "@/lib/membership";
import type { ContentAccessLevel } from "@/data/types";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { PUBLIC_CONTENT_SNAPSHOT_TAG } from "@/lib/cache-tags";

type SnapshotAccess = ContentAccessLevel;

const inflightSnapshots = new Map<SnapshotAccess, Promise<ContentSnapshot>>();

function buildCoalescedSnapshot(access: SnapshotAccess): Promise<ContentSnapshot> {
  const existing = inflightSnapshots.get(access);
  if (existing) return existing;
  const pending = buildContentSnapshot({ accessLevel: access }).finally(() => {
    inflightSnapshots.delete(access);
  });
  inflightSnapshots.set(access, pending);
  return pending;
}

/**
 * Reuse the public catalog snapshot across requests. Club snapshots are keyed
 * by access level so the unlocked payload can never be returned to a locked
 * viewer; the snapshot itself contains no viewer-specific account data.
 */
const getCachedSnapshot = unstable_cache(
  async (access: SnapshotAccess): Promise<ContentSnapshot> =>
    buildCoalescedSnapshot(access),
  ["byte-tiered-content-snapshot-v2"],
  { revalidate: 60, tags: [PUBLIC_CONTENT_SNAPSHOT_TAG] },
);

async function buildSiteSnapshotForRender(): Promise<ContentSnapshot> {
  const viewer = await resolveViewer();
  return getCachedSnapshot(viewer.accessLevel);
}

/** Share the same access-resolved snapshot between layout and page in a render. */
export const buildSiteSnapshot = cache(buildSiteSnapshotForRender);

export type { Viewer };
