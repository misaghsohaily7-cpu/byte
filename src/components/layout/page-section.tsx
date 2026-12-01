import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type SectionTone = "cream" | "surface" | "dim" | "ink";

const SECTION_TONES: Record<SectionTone, string> = {
  cream: "bg-background text-foreground",
  surface: "bg-secondary-background text-foreground",
  dim: "bg-surface-dim text-foreground",
  ink: "bg-ink text-cream",
};

export interface PageSectionProps {
  tone?: SectionTone;
  border?: "bottom" | "top" | "both" | "none";
  maxWidth?: "6xl" | "5xl" | "4xl";
  reveal?: boolean;
  ariaLabel?: string;
  id?: string;
  className?: string;
  containerClassName?: string;
  children: ReactNode;
}

/** Systematic alternating section container shared across public BYTE pages. */
export function PageSection({
  tone = "cream",
  border = "bottom",
  maxWidth = "6xl",
  reveal = false,
  ariaLabel,
  id,
  className,
  containerClassName,
  children,
}: PageSectionProps) {
  return (
    <section
      id={id}
      aria-label={ariaLabel}
      data-reveal={reveal ? "" : undefined}
      className={cn(
        SECTION_TONES[tone],
        border === "bottom" && "border-b-2 border-border",
        border === "top" && "border-t-2 border-border",
        border === "both" && "border-y-2 border-border",
        className,
      )}
    >
      <div
        className={cn(
          "mx-auto w-full px-4 py-10 sm:px-6 md:py-14",
          maxWidth === "6xl" && "max-w-6xl",
          maxWidth === "5xl" && "max-w-5xl",
          maxWidth === "4xl" && "max-w-4xl",
          containerClassName,
        )}
      >
        {children}
      </div>
    </section>
  );
}

export interface SectionHeaderProps {
  kicker?: string;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  inverted?: boolean;
  className?: string;
}

/** Shared section kicker + heading + description rhythm for Neobrutalism content bands. */
export function SectionHeader({
  kicker,
  title,
  description,
  action,
  inverted = false,
  className,
}: SectionHeaderProps) {
  return (
    <div className={cn("mb-7 flex flex-wrap items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        {kicker && (
          <p
            className={cn(
              "font-mono text-[10px] font-bold uppercase tracking-[0.28em]",
              inverted ? "text-mustard" : "text-[var(--vertical-primary)]",
            )}
          >
            {kicker}
          </p>
        )}
        <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">{title}</h2>
        {description && (
          <p
            className={cn(
              "body-fa measure-lead mt-2",
              inverted ? "text-muted-on-dark" : "text-ink-soft",
            )}
          >
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
