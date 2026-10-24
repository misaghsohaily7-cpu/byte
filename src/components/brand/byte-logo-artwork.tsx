import type { CSSProperties } from "react";
import { BYTE_LOGO_PATHS, BYTE_LOGO_PIXELS, BYTE_LOGO_PIXEL_SIZE, BYTE_LOGO_VIEWBOX, byteLogoPixelMotion } from "@/lib/brand-logo";

/** Font-independent artwork shared by the site, print and social preview. */
export function ByteLogoArtwork({ className, width, height }: {
  className?: string;
  width?: number;
  height?: number;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={BYTE_LOGO_VIEWBOX}
      className={className}
      width={width ?? 88}
      height={height ?? 23}
      role="img"
      aria-label="BYTE"
      focusable="false"
      data-byte-logo="six-bites"
    >
      <g fill="currentColor">
        {BYTE_LOGO_PATHS.map((d, index) => <path key={index} d={d} />)}
      </g>
      {BYTE_LOGO_PIXELS.map((pixel, index) => (
        <rect
          key={pixel.id}
          data-vertical={pixel.id}
          className="byte-logo-pixel"
          x={pixel.x}
          y={pixel.y}
          width={BYTE_LOGO_PIXEL_SIZE}
          height={BYTE_LOGO_PIXEL_SIZE}
          fill={pixel.color}
          style={byteLogoPixelMotion(pixel, index) as CSSProperties}
        />
      ))}
    </svg>
  );
}
