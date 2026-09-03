/**
 * CRUMB — the BYTE mascot. An 8-bit pixel bread slice with a bite missing
 * from its top-right corner. Used in loading and empty states
 * ("This page got eaten."). Drawn on a 12×12 grid, brand colors only.
 *
 * variant "chef" (R5b Phase 4, /club hero): CRUMB wearing a chef's toque
 * — cream puff + mustard band on top of the usual slice. One variant,
 * default "slice" renders byte-identical to the pre-Phase-4 art.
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

interface PixelCrumbProps {
  /** Rendered size in px (square). */
  size?: number;
  className?: string;
  title?: string;
  /** "slice" = the classic mascot (default) · "chef" = toque variant */
  variant?: "slice" | "chef";
}

export function PixelCrumb({
  size = 96,
  className,
  title = "CRUMB",
  variant = "slice",
}: PixelCrumbProps) {
  const map = variant === "chef" ? CRUMB_CHEF_MAP : CRUMB_MAP;
  return (
    <svg
      viewBox="0 0 12 12"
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
