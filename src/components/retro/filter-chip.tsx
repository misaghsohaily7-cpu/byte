"use client";

import { cn } from "@/lib/utils";

/**
 * URL-state filter chip — physical retro key, pressed look when active.
 * Shared by /recipes and /log filter consoles.
 */
export function FilterChip({
  active,
  onClick,
  children,
  activeClass,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  activeClass?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "btn-key min-w-12 border-2 border-ink px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-widest",
        active ? (activeClass ?? "bg-ink text-cream") : "bg-surface text-ink hover:bg-surface-dim",
      )}
    >
      {children}
    </button>
  );
}
