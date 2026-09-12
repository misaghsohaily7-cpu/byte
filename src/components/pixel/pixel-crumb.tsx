/**
 * CRUMB — the BYTE mascot. An 8-bit pixel bread slice with a bite missing
 * from its top-right corner. Used in loading and empty states
 * ("This page got eaten."). Drawn on a 12×12 grid (16×16 for the theme
 * knob sprites) with image-rendering: crispEdges; caption grammar and the
 * callers' [ PLACEHOLDER · BYTE ] empty-state rule are unchanged.
 *
 * D1 SIX-COLOR PALETTE (owner decision): ink · crust · bread · mustard ·
 * leaf · brand. O now follows --color-ink so the OUTLINE reads in BOTH
 * themes (a fixed-#211A12 outline vanished on warm-night surfaces —
 * repaired); crust / bread / mustard / brand are LOCKED art colors, leaf
 * follows its token. Seeds (G/R) sprinkle the two new palette members.
 *
 * variant "chef" (R5b Phase 4, /club hero): CRUMB wearing a chef's toque
 * — bread puff + mustard band on top of the usual slice.
 *
 * variants "asleep" / "awake" (R6 STEP A, theme-switch knob): the slice
 * redrawn on a 16×16 grid — asleep = closed eyes + Zz particles, awake =
 * open eyes + smile + a mustard star.
 */

const PALETTE: Record<string, string> = {
  O: "var(--color-ink)", // ink outline — theme-aware, reads on both skins
  C: "#7A4A2B", // crust brown (locked)
  B: "#FFFDF6", // bread interior (locked)
  M: "#F2B72E", // mustard (locked — highlight, floating crumbs, Zz, star)
  G: "var(--color-leaf)", // leaf-green seed (follows the leaf token)
  R: "#E8432D", // brand-red seed (locked identity color, both themes)
};

const CRUMB_MAP = [
  "....OOOO..M.",
  "..OCCCCCO...",
  ".OCBBBBBBO.M",
  ".OCBBBBBBCO.",
  ".OCBGRBBBCO.",
  ".OCBMRBBCO..",
  ".OCBBBBBBCO.",
  ".OCBBBBBBCO.",
  ".OCBBBGBBCO.",
  ".OCBBBBBBCO.",
  ".OCCCCCCCCO.",
  ".OOOOOOOOOO.",
];

const CRUMB_CHEF_MAP = [
  "..OOOOOOO...",
  ".OBBBBBBBO..",
  "OBBBBBBBBBO.",
  "OBBBBBBBBBO.",
  ".OOOOOOOOO..",
  ".OMGMMMMGO..",
  ".OCBBBBBBCO.",
  ".OCBGRBBBCO.",
  ".OCBMRBBCO..",
  ".OCBBBBBBCO.",
  ".OCCCCCCCCO.",
  ".OOOOOOOOOO.",
];

// 16×16 — knob sprite, asleep: closed eyes + Zz drifting off top-right
const CRUMB_ASLEEP_MAP = [
  ".............MMM",
  "..............M.",
  "......OOOO...MMM",
  "....OCCCCCO.....",
  "...OCBBBBBBO..M.",
  "...OCBBBBBBCO...",
  "...OCBGRBBBCO...",
  "...OCBMRBBCO....",
  "...OCBBBBBBCO...",
  "...OCBOOBOOCO...",
  "...OCBBBBBBCO...",
  "...OCBGBBBBBCO..",
  "...OCCCCCCCCO...",
  "...OOOOOOOOOO...",
  "................",
  "................",
];

// 16×16 — knob sprite, awake: open eyes + mustard smile + star top-right
const CRUMB_AWAKE_MAP = [
  "..............M.",
  ".............MMM",
  "......OOOO...M..",
  "....OCCCCCO.....",
  "...OCBBBBBBO....",
  "...OCBGRBBBCO...",
  "...OCBBBBBBCO...",
  "...OCBMRBBCO....",
  "...OCBOBBOBCO...",
  "...OCBOBBOBCO...",
  "...OCBBBBBBCO...",
  "...OCBMMMMBCO...",
  "...OCCCCCCCCO...",
  "...OOOOOOOOOO...",
  "................",
  "................",
];

interface PixelCrumbProps {
  /** Rendered size in px (square). */
  size?: number;
  className?: string;
  title?: string;
  /** "slice" = classic mascot (default) · "chef" = toque · "asleep"/"awake" = 16×16 knob sprites */
  variant?: "slice" | "chef" | "asleep" | "awake";
}

export function PixelCrumb({
  size = 96,
  className,
  title = "CRUMB",
  variant = "slice",
}: PixelCrumbProps) {
  const map =
    variant === "chef"
      ? CRUMB_CHEF_MAP
      : variant === "asleep"
        ? CRUMB_ASLEEP_MAP
        : variant === "awake"
          ? CRUMB_AWAKE_MAP
          : CRUMB_MAP;
  const rows = map.length;
  const cols = map[0]?.length ?? rows;
  return (
    <svg
      viewBox={`0 0 ${cols} ${rows}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      role="img"
      aria-label={title}
      className={className}
      focusable="false"
    >
      {map.flatMap((row, y) =>
        row
          .split("")
          .map((ch, x) => ({ ch, x, y }))
          .filter((px) => PALETTE[px.ch])
          .map(({ ch, x, y }, i) => (
            <rect key={`${x}-${y}-${i}`} x={x} y={y} width={1} height={1} fill={PALETTE[ch]} />
          )),
      )}
    </svg>
  );
}
