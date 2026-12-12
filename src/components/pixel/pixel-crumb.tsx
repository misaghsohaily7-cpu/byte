import { useId } from "react";

export type PixelCrumbMood = "idle" | "wave" | "thinking" | "happy" | "sleepy";

interface PixelCrumbProps {
  size?: number;
  className?: string;
  title?: string;
  variant?: "slice" | "chef" | "asleep" | "awake";
  mood?: PixelCrumbMood;
  decorative?: boolean;
}

const CRUMB_PARTS = [
  { name: "arm-left", x: 52, y: 224, width: 64, height: 84 },
  { name: "arm-right", x: 274, y: 234, width: 84, height: 64 },
  { name: "leg-left", x: 112, y: 338, width: 68, height: 46 },
  { name: "leg-right", x: 186, y: 338, width: 74, height: 46 },
  { name: "brow", x: 229, y: 135, width: 42, height: 14 },
  { name: "mouth", x: 206, y: 189, width: 48, height: 28 },
] as const;

/** Full-body articulated PNG Crumb character with organic limb, blink, brow, mouth, and squash-stretch motion. */
export function PixelCrumb({
  size = 96,
  className,
  title = "CRUMB",
  variant = "slice",
  mood,
  decorative = false,
}: PixelCrumbProps) {
  const id = useId().replace(/:/g, "");
  const effectiveMood: PixelCrumbMood =
    mood ?? (variant === "asleep" ? "sleepy" : variant === "chef" ? "thinking" : "idle");

  const art = <image href="/img/crumb-mascot-og.png" width="384" height="384" />;

  return (
    <svg
      width={size}
      height={size}
      viewBox="-24 -20 432 424"
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : title}
      aria-hidden={decorative || undefined}
      focusable="false"
      data-crumb-variant={variant}
      data-crumb-mood={effectiveMood}
      className={`byte-crumb ${className ?? ""}`}
    >
      <defs>
        <mask id={`${id}-body`} maskUnits="userSpaceOnUse" x="0" y="0" width="384" height="384">
          <rect width="384" height="384" fill="white" />
          {CRUMB_PARTS.map(({ name, ...box }) => (
            <rect key={name} {...box} fill="black" />
          ))}
        </mask>
        {CRUMB_PARTS.map(({ name, ...box }) => (
          <clipPath key={name} id={`${id}-${name}`}>
            <rect {...box} />
          </clipPath>
        ))}
      </defs>

      <ellipse cx="186" cy="382" rx="84" ry="12" className="crumb-shadow" />

      <g className="crumb-rig">
        <g className="crumb-leg-left">
          <g clipPath={`url(#${id}-leg-left)`}>{art}</g>
        </g>
        <g className="crumb-leg-right">
          <g clipPath={`url(#${id}-leg-right)`}>{art}</g>
        </g>

        <g className="crumb-torso">
          <g className="crumb-arm-left">
            <g clipPath={`url(#${id}-arm-left)`}>{art}</g>
          </g>
          <g className="crumb-arm-right">
            <g clipPath={`url(#${id}-arm-right)`}>{art}</g>
          </g>

          <rect x="228" y="134" width="44" height="16" className="crumb-skin-fill" />
          <rect x="205" y="188" width="50" height="30" className="crumb-skin-fill" />

          <g className="crumb-body" mask={`url(#${id}-body)`}>
            {art}
          </g>

          <g className="crumb-brow">
            <g clipPath={`url(#${id}-brow)`}>{art}</g>
          </g>
          <g className="crumb-mouth">
            <g clipPath={`url(#${id}-mouth)`}>{art}</g>
          </g>

          <g className="crumb-eyelid-left">
            <rect x="128" y="150" width="57" height="34" className="crumb-skin-fill" />
            <rect x="128" y="179" width="57" height="5" className="crumb-ink-fill" />
          </g>
          <g className="crumb-eyelid-right">
            <rect x="230" y="156" width="52" height="30" className="crumb-skin-fill" />
            <rect x="230" y="181" width="52" height="5" className="crumb-ink-fill" />
          </g>
        </g>
      </g>
    </svg>
  );
}
