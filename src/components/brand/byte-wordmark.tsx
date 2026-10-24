import { ByteLogoArtwork } from "@/components/brand/byte-logo-artwork";
import { cn } from "@/lib/utils";

export interface ByteWordmarkProps {
  /** Controls the overall size and ink color; artwork proportions stay fixed. */
  className?: string;
  /** optional blinking caret after the pixel mark — footer lock only */
  cursor?: boolean;
  /** Logo links supply the hover and keyboard focus trigger. */
  animated?: boolean;
}

export function ByteWordmark({
  className = "text-xl text-ink",
  cursor = false,
  animated = false,
}: ByteWordmarkProps) {
  return (
    <span
      dir="ltr"
      className={cn("inline-flex max-w-full min-w-0 items-center leading-none", className)}
      data-byte-logo-animated={animated ? "true" : undefined}
    >
      <ByteLogoArtwork className="byte-wordmark-artwork" />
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
