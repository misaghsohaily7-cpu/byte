import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type SectionActionLinkIntent = "browse-all" | "back-hub";
export type SectionActionLinkSize = "xs" | "sm" | "default" | "lg";

export interface SectionActionLinkProps {
  href: string;
  label: string;
  isFa: boolean;
  intent?: SectionActionLinkIntent;
  size?: SectionActionLinkSize;
  className?: string;
}

/**
 * Unified Neobrutalist section/hub action link built on `<Button asChild>`
 * wrapping a real Next.js `<Link>`.
 * - `browse-all`: mustard pressable CTA with forward arrow (`ArrowLeft` in FA, `ArrowRight` in EN).
 * - `back-hub`: neutral pressable CTA with back arrow (`ArrowRight` in FA, `ArrowLeft` in EN).
 */
export function SectionActionLink({
  href,
  label,
  isFa,
  intent = "browse-all",
  size,
  className,
}: SectionActionLinkProps) {
  const isBack = intent === "back-hub";
  const Arrow = isBack
    ? (isFa ? ArrowRight : ArrowLeft)
    : (isFa ? ArrowLeft : ArrowRight);

  const arrowNudgeClass = isBack
    ? (isFa ? "group-hover:translate-x-0.5" : "group-hover:-translate-x-0.5")
    : (isFa ? "group-hover:-translate-x-0.5" : "group-hover:translate-x-0.5");

  const resolvedSize = size ?? "sm";

  return (
    <Button
      asChild
      variant={isBack ? "neutral" : "mustard"}
      size={resolvedSize}
      className={cn(
        "group gap-1.5",
        isFa
          ? "font-body text-xs font-bold normal-case tracking-normal"
          : "font-mono text-[11px] font-bold uppercase tracking-wider",
        resolvedSize === "xs" && (isFa ? "text-[11px]" : "text-[10px]"),
        resolvedSize === "lg" && (isFa ? "text-sm" : "text-xs"),
        className,
      )}
    >
      <Link href={href}>
        {isBack && (
          <Arrow
            className={cn(
              "size-3.5 shrink-0 transition-transform duration-100 motion-reduce:transform-none motion-reduce:transition-none",
              arrowNudgeClass,
            )}
            aria-hidden
          />
        )}
        <span>{label}</span>
        {!isBack && (
          <Arrow
            className={cn(
              "size-3.5 shrink-0 transition-transform duration-100 motion-reduce:transform-none motion-reduce:transition-none",
              arrowNudgeClass,
            )}
            aria-hidden
          />
        )}
      </Link>
    </Button>
  );
}
