"use client";

import { Badge } from "@/components/ui/badge";

/**
 * Monospace spec badge: LABEL value — the BYTE technical unit used on
 * recipe cards, family heroes and variation tables.
 */
export function SpecBadge({ label, value }: { label: string; value: string }) {
  return (
    <Badge variant="verticalMuted" className="items-baseline gap-1.5 px-2.5 py-1 text-[11px] shadow-hard-sm">
      <span className="text-ink-soft">{label}:</span>
      <span className="font-bold">{value}</span>
    </Badge>
  );
}
