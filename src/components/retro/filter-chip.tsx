"use client";

import { cn } from "@/lib/utils";

/**
 * URL-state filter chip — physical retro key, pressed look when active.
 * Shared by /recipes, /shop and /log filter consoles.
 * Rail F4 — `activeData` scopes the vertical CSS-var tokens ON the button
 * itself, so an active world key is colored by ITS palette (and the dark
 * contrast overrides apply) regardless of page context.
 */
export function FilterChip({
  active,
  onClick,
  children,
  activeClass,
  activeData,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  activeClass?: string;
  /** attribute map spread ONLY while active — e.g. { "data-vertical": token } */
  activeData?: Record<string, string>;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      {...(active ? (activeData ?? {}) : {})}
      className={cn(
        "btn-key min-w-12 border-2 border-ink px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-widest",
        active ? (activeClass ?? "bg-ink text-cream") : "bg-surface text-ink hover:bg-surface-dim",
      )}
    >
      {children}
    </button>
  );
}
