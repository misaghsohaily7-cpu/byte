"use client";

import type { ReactNode } from "react";
import { Breadcrumbs, type Crumb } from "@/components/layout/breadcrumbs";
import { cn } from "@/lib/utils";

type HeroTone = "cream" | "surface" | "dim";

const HERO_TONES: Record<HeroTone, string> = {
  cream: "bg-[color-mix(in_srgb,var(--vertical-primary)_6%,var(--color-cream))]",
  surface: "bg-secondary-background",
  dim: "bg-surface-dim",
};

export interface PageHeroProps {
  breadcrumbs?: Crumb[];
  kicker?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  aside?: ReactNode;
  tone?: HeroTone;
  className?: string;
  children?: ReactNode;
}

/** Shared Neobrutalism public page header with optional breadcrumbs, CTA rail, and media slot. */
export function PageHero({
  breadcrumbs,
  kicker,
  title,
  description,
  actions,
  aside,
  tone = "cream",
  className,
  children,
}: PageHeroProps) {
  return (
    <>
      {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}
      <section className={cn("border-b-2 border-border", HERO_TONES[tone], className)}>
        <div
          className={cn(
            "mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14",
            aside && "grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_auto]",
          )}
        >
          <div className="min-w-0">
            {kicker && (
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.28em] text-[var(--vertical-primary)]">
                {kicker}
              </p>
            )}
            <h1 className="mt-2 break-words [overflow-wrap:anywhere] font-display text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">
              {title}
            </h1>
            {description && (
              <p className="body-fa-lg measure-lead mt-4 break-words [overflow-wrap:anywhere] text-ink-soft sm:text-lg">
                {description}
              </p>
            )}
            {actions && (
              <div className="mt-7 flex flex-wrap items-center gap-3">
                {actions}
              </div>
            )}
            {children}
          </div>
          {aside && (
            <div className="hidden justify-center lg:flex" aria-hidden>
              {aside}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
