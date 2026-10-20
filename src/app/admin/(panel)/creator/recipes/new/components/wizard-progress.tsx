"use client";

import { cn } from "@/lib/utils";

const STEPS: { n: 1 | 2 | 3 | 4; label: string; emoji: string }[] = [
  { n: 1, label: "Basics", emoji: "📸" },
  { n: 2, label: "Ingredients", emoji: "🥕" },
  { n: 3, label: "Steps", emoji: "👨‍🍳" },
  { n: 4, label: "Preview", emoji: "✨" },
];

/** WizardProgress (I5) — mobile-first step rail: number chips + a thin bar. */
export function WizardProgress({ current }: { current: 1 | 2 | 3 | 4 }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-1">
        {STEPS.map((s) => {
          const done = s.n < current;
          const active = s.n === current;
          return (
            <div key={s.n} className="flex flex-1 flex-col items-center gap-1 text-center">
              <span
                aria-current={active ? "step" : undefined}
                className={cn(
                  "flex h-9 w-9 items-center justify-center border-2 border-ink font-mono text-sm font-bold",
                  active ? "bg-[var(--vertical-primary)] text-[var(--vertical-text)]" : done ? "bg-leaf-deep text-surface" : "bg-surface text-ink-soft",
                )}
              >
                {done ? "✓" : s.n}
              </span>
              <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">
                <span aria-hidden>{s.emoji} </span>
                {s.label}
              </span>
            </div>
          );
        })}
      </div>
      <div className="h-1.5 w-full border border-ink bg-surface-dim">
        <div
          className="h-full bg-[var(--vertical-primary)] transition-[width] duration-300"
          style={{ width: `${(current / 4) * 100}%` }}
        />
      </div>
    </div>
  );
}
