"use client";

import type { ReactNode } from "react";
import { RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Shared filter reset button across directory screens (/recipes, /log, /shop).
 */
export function ClearFiltersButton({
  label,
  onClick,
  variant = "inline",
  className,
}: {
  label: string;
  onClick: () => void;
  variant?: "inline" | "empty";
  className?: string;
}) {
  if (variant === "empty") {
    return (
      <Button
        type="button"
        variant="mustard"
        onClick={onClick}
        className={cn("gap-2 font-body text-sm font-bold normal-case tracking-normal", className)}
      >
        <RotateCcw className="size-4 shrink-0" aria-hidden />
        {label}
      </Button>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      className={cn(
        "h-9 min-h-9 gap-1.5 bg-surface px-3 font-body text-xs font-bold normal-case tracking-normal text-ink hover:bg-brand-deep hover:text-surface",
        className,
      )}
    >
      <RotateCcw className="size-3.5 shrink-0" aria-hidden />
      {label}
    </Button>
  );
}

/**
 * Shared removable chip for selected ingredient/tag facets in catalog sidebars.
 */
export function ActiveFilterChip({
  label,
  ariaLabel,
  onRemove,
  tone = "brand",
  className,
}: {
  label: ReactNode;
  ariaLabel: string;
  onRemove: () => void;
  tone?: "brand" | "leaf";
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="xs"
      onClick={onRemove}
      aria-label={ariaLabel}
      className={cn(
        "min-h-8 h-auto max-w-full gap-1.5 px-2.5 py-1 font-body text-xs font-bold leading-snug normal-case tracking-normal text-ink",
        tone === "leaf"
          ? "border-leaf-deep bg-leaf/15 hover:bg-leaf/30"
          : "border-border bg-mustard/25 hover:bg-mustard/45",
        className,
      )}
    >
      <span className="min-w-0 truncate">{label}</span>
      <X className="size-3 shrink-0" aria-hidden />
    </Button>
  );
}
