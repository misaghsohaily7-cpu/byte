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
    <nav aria-label="Breadcrumb" className={cn("border-b-2 border-ink bg-surface-dim", className)}>
      <ol className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-1.5 px-4 py-2.5 font-mono text-[11px] uppercase tracking-widest sm:px-6">
        <li>
          <Link
            href="/"
            className="text-ink-soft hover:text-ink hover:underline hover:underline-offset-4"
          >
            {isFa ? common.home_fa : common.home_en}
          </Link>
        </li>
        {items.map((crumb, i) => {
          const isLast = i === items.length - 1;
          return (
            <li key={`${crumb.label}-${i}`} className="flex items-center gap-1.5">
              <span aria-hidden className="text-ink-soft/50">
                /
              </span>
              {crumb.to && !isLast ? (
                <Link
                  href={crumb.to}
                  className="text-ink-soft hover:text-ink hover:underline hover:underline-offset-4"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span aria-current="page" className="font-bold text-ink">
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
