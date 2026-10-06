/**
 * save-shortcut.ts — Rail E9 Win 5: the pure Ctrl/Cmd+S predicate.
 *
 * Pure so the keyboard contract is unit-tested without a DOM, and shared with
 * the undo predicate (Rail E4's undoKeyIntent) so the two shortcuts can be
 * asserted NOT to collide (Z is undo, S is save).
 */
export function isSaveShortcut(event: {
  ctrlKey?: boolean;
  metaKey?: boolean;
  key?: string;
}): boolean {
  return Boolean((event.ctrlKey || event.metaKey) && (event.key === "s" || event.key === "S"));
}
