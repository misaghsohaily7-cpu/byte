import { ByteWordmark } from "@/components/brand/byte-wordmark";
import { cn } from "@/lib/utils";

/** The typographic BYTE logo with its compact six-color pixel signature. */
export function ByteBrandLogo({
  className,
  pixelClassName,
  pixelSize,
}: {
  className?: string;
  pixelClassName?: string;
  pixelSize?: "tiny" | "small" | "large";
}) {
  return (
    <ByteWordmark
      className={cn("font-display text-2xl font-black tracking-[-0.075em] text-ink xl:text-3xl", className)}
      pixelClassName={pixelClassName}
      pixelSize={pixelSize}
    />
  );
}
