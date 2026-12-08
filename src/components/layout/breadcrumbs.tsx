"use client";

import Link from "next/link";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import { cn } from "@/lib/utils";

export interface Crumb {
  label: string;
  /** omit on the last (current) item */
  to?: string;
}

function PixelBreadcrumbSeparator({ isFa }: { isFa: boolean }) {
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center px-0.5 text-cream/45">
      <svg
        width="7"
        height="9"
        viewBox="0 0 7 9"
        fill="currentColor"
        shapeRendering="crispEdges"
        className={isFa ? "" : "-scale-x-100"}
      >
        {/* Crisp 3-step pixel arrow/chevron */}
        <rect x="4" y="1" width="1" height="1" />
        <rect x="3" y="2" width="1" height="1" />
        <rect x="2" y="3" width="1" height="1" />
        <rect x="1" y="4" width="1" height="1" fill="var(--color-mustard)" />
        <rect x="2" y="5" width="1" height="1" />
        <rect x="3" y="6" width="1" height="1" />
        <rect x="4" y="7" width="1" height="1" />
      </svg>
    </span>
  );
}

/**
 * Retro breadcrumb rail: unified Estedad in FA / mono in EN, crisp pixel-art chevron separators,
 * sits on a dark espresso band with a 2px ink bottom border.
 */
export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  const { isFa } = useLanguage();
  const common = UI.common as Record<string, string>;

  return (
    <nav aria-label={isFa ? "مسیر صفحه" : "Breadcrumb"} className={cn("byte-breadcrumb min-h-9 border-b-2 border-border text-cream/70", className)}>
      <ol
        className={cn(
          "mx-auto flex min-h-9 w-full max-w-6xl 2xl:max-w-[1280px] flex-wrap items-center gap-x-1.5 gap-y-1 px-4 py-1 text-xs sm:px-6",
          isFa ? "font-body font-medium tracking-normal" : "font-mono uppercase tracking-widest",
        )}
      >
        <li className="min-w-0">
          <Link
            href="/"
            className="break-words text-cream/70 hover:text-[var(--vertical-primary)] hover:underline hover:underline-offset-4"
          >
            {isFa ? common.home_fa : common.home_en}
          </Link>
        </li>
        {items.map((crumb, i) => {
          const isLast = i === items.length - 1;
          return (
            <li key={`${crumb.label}-${i}`} className="flex min-w-0 max-w-full items-center gap-1.5">
              <PixelBreadcrumbSeparator isFa={isFa} />
              {crumb.to && !isLast ? (
                <Link
                  href={crumb.to}
                  className="min-w-0 break-words [overflow-wrap:anywhere] text-cream/70 hover:text-[var(--vertical-primary)] hover:underline hover:underline-offset-4"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span aria-current="page" className="min-w-0 break-words [overflow-wrap:anywhere] font-bold text-mustard">
                  {crumb.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
