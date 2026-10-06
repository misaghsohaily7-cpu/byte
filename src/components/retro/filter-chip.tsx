"use client";

import { cn } from "@/lib/utils";

/**
 * URL-state filter chip — physical retro key, pressed look when active.
 * Shared by /recipes, /shop and /log filter consoles.
 * Rail F4/F4-FIX — default active/inactive colors consume the
 * --vertical-* tokens, which resolve to the SHELL-SYNCED world when a
 * filter is picked (html[data-vertical]) — the entire site changes color,
 * exactly per the owner's manual test. `activeData`/`activeClass` remain
 * available for consumers that want per-item at-a-glance identity.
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
        active
          ? (activeClass ?? "border-[var(--vertical-primary)] bg-[var(--vertical-primary)] text-[var(--vertical-text)]")
          : "bg-surface text-ink hover:border-[var(--vertical-primary)] hover:tint-vertical",
      )}
    >
      {children}
    </button>
  );
}
