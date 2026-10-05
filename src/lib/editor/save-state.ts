/**
 * save-state.ts — Rail E6: the ONE save-lifecycle state machine for the
 * editor (pure, unit-tested). The UI used to be binary (UNSAVED/ALL SAVED);
 * editors could not tell a save was in flight, so they double-clicked or
 * doubted persistence. This reducer owns every transition:
 *
 *   idle ──EDIT──▶ dirty ──SAVE_START──▶ saving ──SAVE_OK──▶ saved ──EXPIRE──▶ idle
 *                                            └──SAVE_FAIL──▶ error ──EDIT/RETRY──▶ …
 *
 * Rules pinned here:
 *  - a second SAVE_START while saving is a NO-OP (concurrent saves never stack)
 *  - edits that land MID-SAVE are remembered (dirtyDuringSave) so SAVE_OK
 *    returns to dirty instead of falsely reporting "saved"
 *  - error persists until the next EDIT or a retry (never silently cleared)
 *  - CLEAN (undo back to the committed snapshot) returns to idle
 */
export type SaveStatus = "idle" | "dirty" | "saving" | "saved" | "error";

export interface SaveState {
  status: SaveStatus;
  /** epoch ms of the last SUCCESSFUL save (drives "All saved · 14:03") */
  lastSavedAt: number | null;
  /** failure message (error state tooltip) */
  error: string | null;
  /** true when an EDIT landed while a save was in flight */
  dirtyDuringSave: boolean;
}

export const INITIAL_SAVE_STATE: SaveState = {
  status: "idle",
  lastSavedAt: null,
  error: null,
  dirtyDuringSave: false,
};

export type SaveEvent =
  | { type: "EDIT" }
  | { type: "CLEAN" }
  | { type: "SAVE_START" }
  | { type: "SAVE_OK"; at: number }
  | { type: "SAVE_FAIL"; error: string }
  | { type: "SAVED_EXPIRE" };

/** True when a save may start (blocks stacking on an in-flight save). */
export function canStartSave(state: SaveState): boolean {
  return state.status !== "saving";
}

export function saveReducer(state: SaveState, event: SaveEvent): SaveState {
  switch (event.type) {
    case "EDIT":
      // edits during a save are QUEUED, not lost
      if (state.status === "saving") {
        return { ...state, dirtyDuringSave: true };
      }
      return { ...state, status: "dirty", error: null };
    case "CLEAN":
      // undo/redo landed exactly on the committed snapshot
      if (state.status === "saving") return state;
      return { ...state, status: "idle", error: null };
    case "SAVE_START":
      if (!canStartSave(state)) return state; // concurrent save — no-op
      return { ...state, status: "saving", error: null, dirtyDuringSave: false };
    case "SAVE_OK":
      if (state.dirtyDuringSave) {
        // newer edits arrived mid-save → still dirty, but not an error
        return { ...state, status: "dirty", lastSavedAt: event.at, error: null, dirtyDuringSave: false };
      }
      return { ...state, status: "saved", lastSavedAt: event.at, error: null, dirtyDuringSave: false };
    case "SAVE_FAIL":
      return { ...state, status: "error", error: event.error, dirtyDuringSave: false };
    case "SAVED_EXPIRE":
      return state.status === "saved" ? { ...state, status: "idle" } : state;
    default:
      return state;
  }
}

/** "Saved · 14:03" clock label (locale-stable 24h HH:MM). */
export function formatClock(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}
