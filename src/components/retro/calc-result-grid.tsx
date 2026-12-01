"use client";

/**
 * UX1 — the ONE calculator result grid (the ingredient card design used by
 * the pizza/pasta tools since T3): border-2 + shadow-hard-sm cards, display
 * name + mono key chip, big mono amount, optional mono sub line (baker's %
 * / ratio / anything). Shared by every calculator surface so a card never
 * looks different in two places. Prints (no no-print here).
 */

import type { CSSProperties } from "react";
import { useLanguage } from "@/context/language-context";
import { cn } from "@/lib/utils";

export interface CalcResultCell {
  key?: string;
  nameFa: string;
  nameEn: string;
  /** formatted amount (already in the caller's unit) */
  amount: string;
  /** optional mono sub line under the amount (e.g. "62%") */
  sub?: string;
  /** highlight (e.g. the flour row) — cream card background */
  highlight?: boolean;
}

export interface CalcResultGridProps {
  rows: CalcResultCell[];
  className?: string;
  /** columns at the md+ breakpoint — default 3 */
  columns?: 2 | 3;
  /**
   * D1 — SELECTION identity (family/variant/preset — never a typed value).
   * Changing it re-keys the rows so the receipt-line reveal (200ms + 40ms
   * stagger) plays; typing or qty edits re-render the SAME keys, so the
   * rows update in place with zero animation.
   */
  revealKey?: string;
}

export function CalcResultGrid({ rows, className, columns = 3, revealKey }: CalcResultGridProps) {
  const { isFa } = useLanguage();

  return (
    <div
      className={cn(
        "grid gap-[var(--sp-3)] sm:grid-cols-2",
        columns === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2",
        className,
      )}
    >
      {rows.map((row, i) => (
        <div
          key={`${revealKey ?? "static"}|${row.key ?? row.nameEn}`}
          className={cn(
            "tool-card receipt-line rounded-base border-2 border-border p-[var(--sp-4)] shadow-hard-sm",
            row.highlight ? "bg-cream" : "bg-secondary-background",
          )}
          style={{ "--i": i } as CSSProperties}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-base font-bold">
              {isFa ? row.nameFa : row.nameEn}
            </p>
            {row.key && (
              <span
                dir="ltr"
                className="font-mono text-[9px] uppercase tracking-widest text-ink-soft"
              >
                {row.key.toUpperCase()}
              </span>
            )}
          </div>
          <p dir="ltr" className="mt-2 font-mono text-2xl font-bold text-ink">
            {row.amount}
          </p>
          {row.sub && (
            <p dir="ltr" className="mt-1 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
              {row.sub}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
