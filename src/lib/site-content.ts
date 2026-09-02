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

export async function buildSiteSnapshot(): Promise<ContentSnapshot> {
  if (!(await isGatingEnabled())) {
    return buildContentSnapshot(); // OFF: exactly the pre-gating call
  }
  const viewer = await resolveViewer();
  return buildContentSnapshot(viewer);
}

export type { Viewer };
