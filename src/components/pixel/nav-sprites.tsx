import { cn } from "@/lib/utils";

/**
 * NAV SPRITES (R6 STEP C) — the bottom-nav icon set, drawn on an 8×8 grid
 * like every other BYTE pixel asset (integer-scaled 3× = 24px).
 *
 * Map legend:
 *   "."  empty
 *   "#"  body pixel  → fill: currentColor (follows the key's text color:
 *        ink on paper when idle, cream on the pressed ink key)
 *   "*"  brand pixel → fill: var(--nav-accent) — the per-item accent pair
 *        (.nav-item rules in globals.css pick dim on paper / bright on the
 *        pressed key, and dark-mode flips the pairing for the cream panel)
 *
 * Accents: HOME red roof · RECIPES crust loaf · TOOLS leaf wrench ·
 * SHOP mustard bag · ME red bust (matches the mustard/red account keys).
 */
export type NavSpriteName = "home" | "recipes" | "tools" | "shop" | "me";

const MAPS: Record<NavSpriteName, readonly string[]> = {
  home: [
    "...**...",
    "..****..",
    ".******.",
    "########",
    ".##**##.",
    ".##**##.",
    ".##**##.",
    "........",
  ],
  recipes: [
    "........",
    "..****..",
    ".******.",
    "********",
    "********",
    "********",
    ".******.",
    "########",
  ],
  tools: [
    ".**..**.",
    ".******.",
    "..****..",
    "...**...",
    "...##...",
    "...##...",
    "...##...",
    "........",
  ],
  shop: [
    "..#..#..",
    "..#..#..",
    "########",
    "#******#",
    "#******#",
    "#******#",
    "########",
    "........",
  ],
  me: [
    "..****..",
    "..****..",
    "........",
    ".######.",
    "########",
    "########",
    ".######.",
    "........",
  ],
};

export function NavSprite({
  name,
  className,
}: {
  name: NavSpriteName;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 8 8"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
      className={cn("h-6 w-6", className)}
    >
      {MAPS[name].flatMap((row, y) =>
        [...row].map((ch, x) =>
          ch === "." ? null : (
            <rect
              key={`${y}-${x}`}
              x={x}
              y={y}
              width={1}
              height={1}
              fill={ch === "*" ? "var(--nav-accent)" : "currentColor"}
            />
          ),
        ),
      )}
    </svg>
  );
}
