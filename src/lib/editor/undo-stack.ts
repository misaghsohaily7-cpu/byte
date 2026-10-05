/**
 * undo-stack.ts — Rail E4: the CLIENT-SIDE undo/redo safety net for the
 * recipe editor. A bad edit becomes permanent the moment the 15s autosave
 * commits, so this stack keeps the last N pre-save checkpoints in memory;
 * the shell toolbar + Ctrl+Z / Ctrl+Shift+Z restore them instantly.
 *
 * SCOPE (owner-confirmed): snapshot-level, in-memory, last N checkpoints.
 * OUT of scope: server-side version history and cross-refresh persistence.
 *
 * Contract (spec, verbatim): push() a checkpoint BEFORE a save commits;
 * undo() returns the previous checkpoint (and moves it to `future`);
 * redo() walks back forward. A fresh push CLEARS the redo branch — the
 * classic linear-history rule.
 */

export interface UndoState {
  /** JSON snapshot of the editor state at the checkpoint */
  snapshot: string;
  /** epoch ms when the checkpoint was taken */
  timestamp: number;
  /** human label for the toolbar tooltip, e.g. "Formula / variation edit" */
  label: string;
}

export const UNDO_STACK_MAX = 20;

export class UndoStack {
  private past: UndoState[] = [];
  private future: UndoState[] = [];
  private readonly maxSize: number;

  constructor(maxSize: number = UNDO_STACK_MAX) {
    this.maxSize = Math.max(1, Math.floor(maxSize));
  }

  /** Record a pre-change checkpoint. Clears the redo branch (linear history). */
  push(snapshot: string, label: string): void {
    this.past.push({ snapshot, timestamp: Date.now(), label });
    if (this.past.length > this.maxSize) this.past.shift();
    this.future = [];
  }

  /** Step back: returns the checkpoint to restore (moved to the redo branch). */
  undo(): UndoState | null {
    const state = this.past.pop();
    if (!state) return null;
    this.future.push(state);
    return state;
  }

  /** Step forward: returns the checkpoint to restore (moved back to past). */
  redo(): UndoState | null {
    const state = this.future.pop();
    if (!state) return null;
    this.past.push(state);
    return state;
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  /** Label of the NEXT undo target (drives the toolbar tooltip). */
  lastLabel(): string | null {
    return this.past.length > 0 ? this.past[this.past.length - 1].label : null;
  }

  /** Label of the NEXT redo target. */
  nextRedoLabel(): string | null {
    return this.future.length > 0 ? this.future[this.future.length - 1].label : null;
  }

  /** Depth diagnostics (tests + future "N steps" badge). */
  size(): { past: number; future: number } {
    return { past: this.past.length, future: this.future.length };
  }
}

/**
 * Keyboard intent for the undo shortcuts. Ctrl/Cmd+Z = undo; adding Shift
 * (or Ctrl+Y) = redo. Pure so the shell binding is unit-testable.
 */
export function undoKeyIntent(
  event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey">,
): "undo" | "redo" | null {
  const mod = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();
  if (!mod) return null;
  if (key === "y") return "redo"; // Ctrl/Cmd+Y (Windows convention)
  if (key !== "z") return null;
  return event.shiftKey ? "redo" : "undo";
}

/**
 * The imperative bridge an ISLAND registers with the shared shell. The shell
 * owns no entity state, so the island exposes only these verbs; the shell
 * renders the toolbar + binds the keys.
 */
export interface UndoBridge {
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  lastLabel: () => string | null;
}
