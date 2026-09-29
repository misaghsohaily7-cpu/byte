/**
 * tablist-keys.ts — Arrow-key navigation for the editor's custom tablist
 * (Rail F2, extracted so the contract is unit-testable). Follows the W3C
 * authoring practice: ArrowRight/ArrowLeft cycle (wrapping), Home/End jump;
 * any other key is ignored (returns null → the caller keeps the selection).
 */
export type TabKey = "ArrowRight" | "ArrowLeft" | "Home" | "End";

export function tabAfterKey(
  tabs: readonly string[],
  current: string,
  key: string,
): string | null {
  const idx = tabs.indexOf(current);
  if (idx < 0) return null;
  switch (key) {
    case "ArrowRight":
      return tabs[(idx + 1) % tabs.length];
    case "ArrowLeft":
      return tabs[(idx - 1 + tabs.length) % tabs.length];
    case "Home":
      return tabs[0];
    case "End":
      return tabs[tabs.length - 1];
    default:
      return null;
  }
}
