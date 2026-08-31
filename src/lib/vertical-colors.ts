import type { ColorToken } from "@/data/types";

/**
 * Maps a vertical's color token (from verticals.json) to static Tailwind
 * utility classes. Adding a new vertical in JSON automatically works:
 * unknown tokens fall back to mustard so nothing ever breaks.
 */
const VERTICAL_COLORS: Record<
  ColorToken,
  { bg: string; text: string; chip: string }
> = {
  mustard: { bg: "bg-mustard", text: "text-ink", chip: "bg-mustard text-ink" },
  brand: { bg: "bg-brand", text: "text-surface", chip: "bg-brand text-surface" },
  crust: { bg: "bg-crust", text: "text-surface", chip: "bg-crust text-surface" },
  leaf: { bg: "bg-leaf", text: "text-surface", chip: "bg-leaf text-surface" },
  olive: { bg: "bg-olive", text: "text-surface", chip: "bg-olive text-surface" },
};

export function getVerticalColor(token: string) {
  return VERTICAL_COLORS[token as ColorToken] ?? VERTICAL_COLORS.mustard;
}
