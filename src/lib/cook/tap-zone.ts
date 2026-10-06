/**
 * tap-zone.ts (CM1) — PURE tap/keyboard intent for the step screen.
 * RTL reading direction: tapping the LEFT half advances (next), the RIGHT half
 * goes back (prev). The timer button/link lives INSIDE the step card and is
 * excluded via pointer-events scoping in the component (this helper is the
 * only decision source).
 */

export type StepIntent = "next" | "prev" | "exit";

export function tapZoneIntent(clientX: number, width: number): "next" | "prev" {
  if (width <= 0) return "next";
  return clientX < width / 2 ? "next" : "prev";
}

/** Keyboard mirrors the tap zones (RTL): ArrowLeft=next, ArrowRight=prev. */
export function stepKeyIntent(key: string): StepIntent | null {
  if (key === "ArrowLeft") return "next";
  if (key === "ArrowRight") return "prev";
  if (key === "Escape") return "exit";
  return null;
}
