import { useId } from "react";

interface PixelCrumbProps {
  size?: number;
  className?: string;
  title?: string;
  variant?: "slice" | "chef" | "asleep" | "awake";
  decorative?: boolean;
}

/** Art stays shared; clipped limbs rotate about their attachment points. */
export function PixelCrumb({ size = 96, className, title = "CRUMB", variant = "slice", decorative = false }: PixelCrumbProps) {
  const id = useId().replace(/:/g, "");
  const parts = [
    { name: "arm-left", x: 0, y: 235, width: 104, height: 74 },
    { name: "arm-right", x: 280, y: 238, width: 104, height: 63 },
    { name: "leg-left", x: 116, y: 340, width: 70, height: 44 },
    { name: "leg-right", x: 186, y: 340, width: 78, height: 44 },
  ];
  const art = <image href="/img/crumb-mascot.webp" width="384" height="384" />;
  return (
    <svg width={size} height={size} viewBox="-16 -16 416 416"
      role={decorative ? undefined : "img"} aria-label={decorative ? undefined : title}
      aria-hidden={decorative || undefined} focusable="false"
      data-crumb-variant={variant} className={`byte-crumb ${className ?? ""}`}>
      <defs>
        <mask id={`${id}-body`} maskUnits="userSpaceOnUse" x="0" y="0" width="384" height="384">
          <rect width="384" height="384" fill="white" />
          {parts.map(({name, ...box}) => <rect key={name} {...box} fill="black" />)}
        </mask>
        {parts.map(({name, ...box}) => <clipPath key={name} id={`${id}-${name}`}><rect {...box} /></clipPath>)}
      </defs>
      <g className="crumb-rig">
        <g className="crumb-body" mask={`url(#${id}-body)`}>{art}</g>
        {parts.map(({name}) => <g key={name} className={`crumb-${name}`}><g clipPath={`url(#${id}-${name})`}>{art}</g></g>)}
      </g>
    </svg>
  );
}
