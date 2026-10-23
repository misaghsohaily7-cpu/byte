import { VerticalPixelMark } from "@/components/brand/vertical-pixel-mark";

/**
 * BYTE WORDMARK — BYTE plus the compact six-vertical pixel mark.
 *
 * LOCKS (D1 brand micro):
 *  - the six-pixel mark follows BYTE on the physical right (the Latin
 *    wordmark is always LTR, even inside Persian layouts);
 *  - the pixel signature is vertically centered beside the type;
 *  - an optional blinking caret belongs ONLY to a footer lock (`cursor`),
 *    header and print stay static;
 *  - dir="ltr" always (Latin wordmark).
 */

export interface ByteWordmarkProps {
  /** type classes (font-display, text-*, font-bold, color of WORD part) */
  className?: string;
  /** optional blinking caret after the pixel mark — footer lock only */
  cursor?: boolean;
  /** optional contrast treatment for the pixel mark on non-surface backgrounds */
  pixelClassName?: string;
  /** scale the pixel signature with a larger wordmark */
  pixelSize?: "tiny" | "small" | "large";
}

export function ByteWordmark({
  className = "font-display text-xl font-bold",
  cursor = false,
  pixelClassName,
  pixelSize = "tiny",
}: ByteWordmarkProps) {
  return (
    <span
      dir="ltr"
      className={`inline-flex items-center leading-none tracking-tight ${className}`}
      style={{ paddingInline: "0.12em" }}
    >
      BYTE
      <VerticalPixelMark size={pixelSize} className={`ms-2 shrink-0 self-center ${pixelClassName ?? ""}`} />
      {cursor && (
        <span
          aria-hidden
          className="animate-blink inline-block self-center bg-current"
          style={{ width: "0.14em", height: "0.52em", marginInlineStart: "0.14em" }}
        />
      )}
    </span>
  );
}
