/** Keyboard intent for the visible previous/next controls in Cook Mode. */

export type StepIntent = "next" | "prev" | "exit";

/** Arrow keys mirror the visual position of the controls in the current direction. */
export function stepKeyIntent(key: string, direction: "rtl" | "ltr" = "rtl"): StepIntent | null {
  if (key === "ArrowLeft") return direction === "rtl" ? "next" : "prev";
  if (key === "ArrowRight") return direction === "rtl" ? "prev" : "next";
  if (key === "Escape") return "exit";
  return null;
}
