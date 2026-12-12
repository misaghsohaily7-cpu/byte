import { ByteWordmark, type ByteWordmarkProps } from "@/components/brand/byte-wordmark";
import { cn } from "@/lib/utils";

/** Official six-bite wordmark, with proportional pixels at every size. */
export function ByteBrandLogo({
  className,
  animated,
}: Pick<ByteWordmarkProps, "className" | "animated">) {
  return (
    <ByteWordmark
      className={cn("font-display text-2xl font-black tracking-[-0.075em] text-logo-ink xl:text-3xl", className)}
      animated={animated}
    />
  );
}
