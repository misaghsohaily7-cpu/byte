/**
 * CRUMB — the BYTE mascot. An 8-bit pixel bread slice with a bite missing
 * from its top-right corner. Used in loading and empty states
 * ("This page got eaten."). Drawn on a 12×12 grid, brand colors only.
 *
 * variant "chef" (R5b Phase 4, /club hero): CRUMB wearing a chef's toque
 * — cream puff + mustard band on top of the usual slice. One variant,
 * default "slice" renders byte-identical to the pre-Phase-4 art.
 *
 * variants "asleep" / "awake" (R6 STEP A, theme-switch knob): the slice
 * redrawn on a 16×16 grid — asleep = closed eyes + Zz particles, awake =
 * open eyes + smile + a mustard star. Existing variants are untouched.
 */

const PALETTE: Record<string, string> = {
  O: "#211A12", // ink outline
  C: "#7A4A2B", // crust brown
  B: "#FFFDF6", // bread interior
  M: "#F2B72E", // mustard (highlight + floating crumbs)
};

const CRUMB_MAP = [
  "....OOOO..M.",
  "..OCCCCCO...",
  ".OCBBBBBBO.M",
  ".OCBBBBBBCO.",
  ".OCBBBBBBCO.",
  ".OCBMMBBCO..",
  ".OCBBBBBBCO.",
  ".OCBBBBBBCO.",
  ".OCBBBBBBCO.",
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
  ".OMMMMMMMO..",
  ".OCBBBBBBCO.",
  ".OCBBBBBBCO.",
  ".OCBMMBBCO..",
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
  "...OCBBBBBBCO...",
  "...OCBMMBBCO....",
  "...OCBBBBBBCO...",
  "...OCBOOBOOCO...",
  "...OCBBBBBBCO...",
  "...OCBBBBBBCO...",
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
  "...OCBBBBBBCO...",
  "...OCBBBBBBCO...",
  "...OCBMMBBCO....",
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
