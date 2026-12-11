"use client";

/**
 * ingredient-usage-list.tsx — Rail E7 impact drill-down (reusable).
 *
 * Renders the recipes a formula ingredient feeds: a vertical-tinted badge,
 * a link straight into that recipe's editor, its variation count, and a
 * DRAFT marker so the editor knows when the impacted content is unpublished.
 * Heavy usage is capped with a "show more" toggle (never a wall of rows).
 *
 * The list is presentational — fetching lives in useIngredientUsage so the
 * same rows feed the edit dialog and both confirmations.
 */
import { useState } from "react";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getVerticalColor } from "@/lib/vertical-colors";
import { cn } from "@/lib/utils";
import type { IngredientUsageItem } from "@/lib/repositories/taxonomy";

/** Rows shown before the "show more" toggle appears (heavy usage cap). */
export const USAGE_PAGE_SIZE = 10;

/** The recipe editor route is keyed by RECIPE ID in this app (not slug). */
export function recipeEditorHref(recipeId: string): string {
  return `/admin/recipes/${encodeURIComponent(recipeId)}/edit`;
}

/**
 * PURE — the delete/save confirmation preview: the first `max` recipe names
 * plus how many were withheld. `names: []` means "no names available" (still
 * loading or no usage), so callers fall back to a count-only line.
 */
export function usagePreview(
  items: Pick<IngredientUsageItem, "recipeTitleFa" | "recipeTitleEn">[],
  max = 3,
): { names: string[]; more: number; hasNames: boolean } {
  const names = items.slice(0, max).map((i) => i.recipeTitleFa || i.recipeTitleEn);
  return { names, more: Math.max(0, items.length - names.length), hasNames: names.length > 0 };
}

/**
 * Compact preview for the delete/save confirmations: the first few recipe
 * names + "…and N more". Renders nothing when no names are available, so the
 * caller keeps its count-only line as the fallback.
 */
export function UsagePreview({
  items,
  loading = false,
  max = 3,
}: {
  items: IngredientUsageItem[];
  loading?: boolean;
  max?: number;
}) {
  const { names, more, hasNames } = usagePreview(items, max);
  if (loading) {
    return <span className="text-ink-soft">checking impact…</span>;
  }
  if (!hasNames) return null;
  return (
    <ul className="mt-1 space-y-0.5">
      {names.map((name, i) => (
        <li key={`${i}-${name}`}>• {name}</li>
      ))}
      {more > 0 && <li className="text-ink-soft">…and {more} more</li>}
    </ul>
  );
}

export function IngredientUsageList({
  items,
  loading = false,
  className,
}: {
  items: IngredientUsageItem[];
  loading?: boolean;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);

  if (loading) {
    return (
      <p className={cn("mt-2 flex items-center gap-2 font-mono text-[10px] text-ink-soft", className)}>
        <LoaderCircle className="h-3 w-3 animate-spin" aria-hidden />
        checking usage…
      </p>
    );
  }
  if (items.length === 0) {
    return (
      <p className={cn("mt-2 font-mono text-[10px] text-ink-soft", className)}>
        Not used in any recipes
      </p>
    );
  }

  const visible = expanded ? items : items.slice(0, USAGE_PAGE_SIZE);
  const hidden = items.length - visible.length;

  return (
    <>
      <ul className={cn("mt-2 space-y-1", className)}>
        {visible.map((item) => {
          const theme = getVerticalColor(item.verticalColor);
          return (
            <li key={item.recipeId} className="flex flex-wrap items-center gap-2">
              <span
                {...theme.data}
                className={cn(
                  "border-2 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest",
                  theme.chip,
                )}
              >
                {item.vertical}
              </span>
              <Link
                href={recipeEditorHref(item.recipeId)}
                dir="rtl"
                className="font-mono text-[11px] text-ink underline-offset-2 hover:underline"
              >
                {item.recipeTitleFa}
              </Link>
              <span className="font-mono text-[9px] text-ink-soft">
                {item.variationCount} variation{item.variationCount === 1 ? "" : "s"}
              </span>
              {!item.isPublished && (
                <Badge variant="muted" size="xs" className="font-mono uppercase tracking-widest">
                  draft
                </Badge>
              )}
            </li>
          );
        })}
      </ul>
      {hidden > 0 && (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => setExpanded(true)}
          className="mt-1 font-mono text-[9px] uppercase tracking-widest text-ink-soft hover:text-ink"
        >
          show {hidden} more
        </Button>
      )}
    </>
  );
}
