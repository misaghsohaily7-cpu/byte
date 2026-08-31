/**
 * CRUMB — the BYTE mascot. An 8-bit pixel bread slice with a bite missing
 * from its top-right corner. Used in loading and empty states
 * ("This page got eaten."). Drawn on a 12×12 grid, brand colors only.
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

interface PixelCrumbProps {
  /** Rendered size in px (square). */
  size?: number;
  className?: string;
  title?: string;
}

export function PixelCrumb({ size = 96, className, title = "CRUMB" }: PixelCrumbProps) {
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
      {CRUMB_MAP.flatMap((row, y) =>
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
