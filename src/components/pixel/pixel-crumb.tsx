/**
 * CRUMB — BYTE's pixel mascot: a recognizable slice of toast with a rounded
 * top, a browned crust, square shoulders, and a flat heel. Its ink eyes and
 * crooked red smile give it a curious, welcoming character. The chef and
 * theme-switch forms keep the same toast silhouette and face.
 *
 * D1 BYTE PALETTE (owner decision): ink · crust · bread · mustard · leaf ·
 * brand. This toast uses the relevant subset. O follows --color-ink so OUTLINE reads in BOTH
 * themes (a fixed-#211A12 outline vanished on warm-night surfaces —
 * repaired); crust / bread / mustard / brand are LOCKED art colors.
 *
 * variant "chef": same character wearing a chef's toque and mustard band.
 *
 * variants "asleep" / "awake" (theme-switch knob): the same toast face on
 * a 16×16 grid, with closed or open eyes and the red signature kept clear.
 */

const PALETTE: Record<string, string> = {
  O: "var(--color-ink)", // ink outline — theme-aware, reads on both skins
  C: "#7A4A2B", // crust brown (locked)
  B: "#FFFDF6", // bread interior (locked)
  M: "#F2B72E", // mustard toque band / accent (locked identity color)
  R: "#E8432D", // tiny red smile signature (locked identity color)
};

const centerSprite = (rows: string[]) =>
  rows.map((row) => row.padStart(Math.floor((16 + row.length) / 2), ".").padEnd(16, "."));

const TOAST_BODY = [
  "OOOOOO",
  "OOCCCCOO",
  "OCCBBBBCCO",
  "OCBBBBBBCCO",
  "OCBBBBBBBBCO",
  "OCBBBBBBBBBCO",
  "OCBBBBBBBBBCO",
  "OCBBBOBBOBBCO",
  "OCBBBBBBBBBCO",
  "OCBBBBBRRBBBCO",
  "OCBBBBBBBBBCO",
  "OCBBBBBBBBBCO",
  "OCCBBBBBBBBCCO",
  "OOCCCCCCCCCCOO",
  "OOOOOOOOOOOOOO",
];

const CRUMB_MAP = centerSprite(TOAST_BODY);

const CRUMB_CHEF_MAP = centerSprite([
  "....OOOO....",
  "..OOOBBBBOOO..",
  ".OOBBBBBBBBOO.",
  "..OOOOOOOOOO..",
  "..OMMMMMMMMOO..",
  ...TOAST_BODY.slice(2),
]);

// Theme-switch faces use the same toasted silhouette, with sleepy/open eyes.
const CRUMB_ASLEEP_MAP = centerSprite([
  ...TOAST_BODY.slice(0, 7),
  "OCBBBOOOBBBCO",
  "OCBBBBBBBBBCO",
  "OCBBBBBRRBBBCO",
  ...TOAST_BODY.slice(10),
]);

const CRUMB_AWAKE_MAP = centerSprite([
  ...TOAST_BODY.slice(0, 7),
  "OCBBBOBBOBBCO",
  "OCBBBBBBBBBCO",
  "OCBBBBBRRBBBCO",
  ...TOAST_BODY.slice(10),
]);

interface PixelCrumbProps {
  /** Rendered size in px (square). */
  size?: number;
  className?: string;
  title?: string;
  /** "slice" = classic mascot (default) · "chef" = toque · "asleep"/"awake" = 16×16 knob sprites */
  variant?: "slice" | "chef" | "asleep" | "awake";
  /** Omit image semantics when the crumb is only decorative. */
  decorative?: boolean;
}

export function PixelCrumb({
  size = 96,
  className,
  title = "CRUMB",
  variant = "slice",
  decorative = false,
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
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : title}
      aria-hidden={decorative || undefined}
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
