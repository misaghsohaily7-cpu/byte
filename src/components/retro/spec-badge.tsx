"use client";

/**
 * Monospace spec badge: LABEL value — the BYTE technical unit used on
 * recipe cards, family heroes and variation tables.
 */
export function SpecBadge({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex items-baseline gap-1.5 border-2 border-ink bg-[var(--vertical-muted)] px-2.5 py-1 font-mono text-[11px] shadow-hard-sm">
      <span className="text-ink-soft">{label}</span>
      <span className="font-bold">{value}</span>
    </span>
  );
}
