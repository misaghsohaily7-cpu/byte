"use client";

import { useState, type ReactNode } from "react";
import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { toPersianDigits } from "@/lib/design/numbers";
import { cn } from "@/lib/utils";

export interface CatalogSidebarLayoutProps {
  sidebar: ReactNode;
  sidebarTitle: string;
  sidebarLabel?: string;
  activeFilterCount?: number;
  onClearAll?: () => void;
  clearLabel?: string;
  resultsSummary?: ReactNode;
  isFa: boolean;
  sidebarWidth?: "default" | "wide";
  className?: string;
  mainClassName?: string;
  children: ReactNode;
}

/**
 * Shared two-column catalog layout with a sticky vertical filter sidebar on desktop
 * and a slide-over filter sheet trigger bar on mobile viewports.
 */
export function CatalogSidebarLayout({
  sidebar,
  sidebarTitle,
  sidebarLabel,
  activeFilterCount = 0,
  onClearAll,
  clearLabel,
  resultsSummary,
  isFa,
  sidebarWidth = "default",
  className,
  mainClassName,
  children,
}: CatalogSidebarLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const countText = isFa ? toPersianDigits(String(activeFilterCount)) : String(activeFilterCount);
  const resolvedClearLabel = clearLabel ?? (isFa ? "پاک‌کردن" : "Clear");

  return (
    <div className="min-w-0">
      {/* Mobile compact filter trigger bar + Sheet drawer */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-base border-2 border-border bg-surface px-3 py-2.5 shadow-shadow-sm lg:hidden">
        <div className="flex items-center gap-2">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant={activeFilterCount > 0 ? "mustard" : "neutral"}
                className="h-10 gap-2 px-3 font-body text-xs font-bold normal-case tracking-normal"
              >
                <SlidersHorizontal className="size-4 shrink-0" aria-hidden />
                <span>{sidebarTitle}</span>
                {activeFilterCount > 0 && (
                  <Badge variant="neutral" size="xs" dir="ltr" className="font-mono text-[10px] font-bold">
                    {countText}
                  </Badge>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent side="start" className="flex w-[min(92vw,22rem)] flex-col gap-0 bg-surface p-0">
              <SheetHeader className="shrink-0 flex-row items-center justify-between gap-2 border-b-2 border-line bg-cream px-4 py-3.5 pe-16">
                <SheetTitle className="flex items-center gap-2 font-display text-base font-bold text-ink">
                  <SlidersHorizontal className="size-4 shrink-0 text-brand-deep" aria-hidden />
                  <span>{sidebarTitle}</span>
                  {activeFilterCount > 0 && (
                    <Badge variant="mustard" size="xs" dir="ltr" className="font-mono text-[10px] font-bold">
                      {countText}
                    </Badge>
                  )}
                </SheetTitle>
              </SheetHeader>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
                {sidebar}
              </div>
              <SheetFooter className="shrink-0 flex-row items-center gap-2 border-t-2 border-line bg-cream p-3">
                {activeFilterCount > 0 && onClearAll && (
                  <Button
                    type="button"
                    variant="neutral"
                    size="sm"
                    onClick={onClearAll}
                    className="h-10 gap-1.5 px-3 font-body text-xs font-bold normal-case tracking-normal"
                  >
                    <RotateCcw className="size-3.5 shrink-0" aria-hidden />
                    <span>{resolvedClearLabel}</span>
                  </Button>
                )}
                <SheetClose asChild>
                  <Button
                    type="button"
                    variant="mustard"
                    size="sm"
                    className="h-10 flex-1 font-body text-xs font-bold normal-case tracking-normal"
                  >
                    {isFa ? "مشاهده نتایج" : "Show results"}
                  </Button>
                </SheetClose>
              </SheetFooter>
            </SheetContent>
          </Sheet>

          {activeFilterCount > 0 && onClearAll && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-base border-2 border-border/60 bg-cream px-2.5 font-body text-xs font-bold text-ink transition-colors duration-100 hover:border-border hover:bg-brand-deep hover:text-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <RotateCcw className="size-3.5 shrink-0" aria-hidden />
              <span>{resolvedClearLabel}</span>
            </button>
          )}
        </div>

        {resultsSummary && <div className="min-w-0">{resultsSummary}</div>}
      </div>

      {/* Desktop 2-column grid with sticky sidebar */}
      <div
        className={cn(
          "grid grid-cols-1 items-start gap-6",
          sidebarWidth === "wide"
            ? "lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[21rem_minmax(0,1fr)]"
            : "lg:grid-cols-[17.5rem_minmax(0,1fr)] xl:grid-cols-[18.5rem_minmax(0,1fr)]",
          className,
        )}
      >
        <aside
          aria-label={sidebarLabel ?? sidebarTitle}
          className="hidden min-w-0 lg:block lg:sticky lg:top-[calc(var(--site-header-h)+1rem)] lg:self-start"
        >
          <div className="flex flex-col overflow-hidden rounded-base border-2 border-border bg-surface shadow-shadow lg:max-h-[calc(100dvh-var(--site-header-h)-2rem)]">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-line bg-cream px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <SlidersHorizontal className="size-4 shrink-0 text-brand-deep" aria-hidden />
                <h2 className="truncate font-display text-sm font-bold text-ink">{sidebarTitle}</h2>
                {activeFilterCount > 0 && (
                  <Badge variant="mustard" size="xs" dir="ltr" className="shrink-0 font-mono text-[10px] font-bold">
                    {countText}
                  </Badge>
                )}
              </div>
              {activeFilterCount > 0 && onClearAll && (
                <button
                  type="button"
                  onClick={onClearAll}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-base border border-border/60 bg-surface px-2 py-1 font-body text-[11px] font-bold text-ink transition-colors duration-100 hover:border-border hover:bg-brand-deep hover:text-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <RotateCcw className="size-3" aria-hidden />
                  <span>{resolvedClearLabel}</span>
                </button>
              )}
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
              {sidebar}
            </div>
          </div>
        </aside>

        <div className={cn("min-w-0 space-y-5", mainClassName)}>{children}</div>
      </div>
    </div>
  );
}

/**
 * Clean vertical section wrapper for grouped controls inside CatalogSidebarLayout.
 */
export function FilterSidebarGroup({
  title,
  icon,
  badge,
  children,
  className,
}: {
  title: string;
  icon?: ReactNode;
  badge?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2.5 border-t border-line pt-4 first:border-t-0 first:pt-0", className)}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-body text-xs font-bold text-ink">
          {icon}
          <span>{title}</span>
        </h3>
        {badge}
      </div>
      {children}
    </div>
  );
}

export interface FilterSidebarOptionProps {
  active?: boolean;
  label: ReactNode;
  count?: ReactNode;
  leading?: ReactNode;
  onClick?: () => void;
  href?: string;
  role?: "radio";
  ariaChecked?: boolean;
  ariaPressed?: boolean;
  activeClassName?: string;
  dataAttrs?: Record<string, string>;
  className?: string;
}

/**
 * Uniform vertical option row (button or anchor link) used in sidebar filter groups.
 */
export function FilterSidebarOption({
  active = false,
  label,
  count,
  leading,
  onClick,
  href,
  role,
  ariaChecked,
  ariaPressed,
  activeClassName,
  dataAttrs,
  className,
}: FilterSidebarOptionProps) {
  const sharedClassName = cn(
    "flex w-full cursor-pointer items-center justify-between gap-2 rounded-base border-2 px-3 py-2 text-start font-body text-xs font-bold transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
    active
      ? activeClassName ?? "border-border bg-mustard text-ink-on-accent"
      : "border-border/50 bg-cream text-ink hover:border-border hover:bg-secondary-background",
    className,
  );

  const inner = (
    <>
      <span className="flex min-w-0 items-center gap-2">
        {leading}
        <span className="truncate">{label}</span>
      </span>
      {count !== undefined && count !== null && (
        <span dir="ltr" className={cn("shrink-0 font-mono text-[11px] font-bold", active ? "opacity-85" : "text-ink-soft")}>
          {count}
        </span>
      )}
    </>
  );

  if (href) {
    return (
      <a href={href} className={sharedClassName} {...dataAttrs}>
        {inner}
      </a>
    );
  }

  return (
    <button
      type="button"
      role={role}
      aria-checked={role === "radio" ? ariaChecked ?? active : undefined}
      aria-pressed={role !== "radio" ? ariaPressed ?? active : undefined}
      onClick={onClick}
      className={sharedClassName}
      {...dataAttrs}
    >
      {inner}
    </button>
  );
}
