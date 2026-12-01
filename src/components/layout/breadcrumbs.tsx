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

/**
 * Retro breadcrumb rail: mono, uppercase, "/" separators,
 * sits on a surface-dim band with a 2px ink bottom border.
 */
export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  const { isFa } = useLanguage();
  const common = UI.common as Record<string, string>;

  return (
    <nav aria-label={isFa ? "مسیر صفحه" : "Breadcrumb"} className={cn("byte-breadcrumb min-h-9 border-b-2 border-border text-cream/70", className)}>
      <ol className="mx-auto flex min-h-9 w-full max-w-6xl 2xl:max-w-[1280px] flex-wrap items-center gap-x-1.5 gap-y-1 px-4 py-1 font-mono text-xs uppercase tracking-widest sm:px-6">
        <li>
          <Link
            href="/"
            className="text-cream/70 hover:text-[var(--vertical-primary)] hover:underline hover:underline-offset-4"
          >
            {isFa ? common.home_fa : common.home_en}
          </Link>
        </li>
        {items.map((crumb, i) => {
          const isLast = i === items.length - 1;
          return (
            <li key={`${crumb.label}-${i}`} className="flex items-center gap-1.5">
              <span aria-hidden className="text-cream/40">
                /
              </span>
              {crumb.to && !isLast ? (
                <Link
                  href={crumb.to}
                  className="text-cream/70 hover:text-[var(--vertical-primary)] hover:underline hover:underline-offset-4"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span aria-current="page" className="font-bold text-mustard">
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
