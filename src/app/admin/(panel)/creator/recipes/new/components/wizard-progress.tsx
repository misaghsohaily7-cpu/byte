"use client";

import { Camera, Carrot, Check, ChefHat, Sparkles, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS: { n: 1 | 2 | 3 | 4; label: string; icon: LucideIcon }[] = [
  { n: 1, label: "Basics", icon: Camera },
  { n: 2, label: "Ingredients", icon: Carrot },
  { n: 3, label: "Steps", icon: ChefHat },
  { n: 4, label: "Preview", icon: Sparkles },
];

/** WizardProgress (I5) — mobile-first step rail: number chips + a thin bar. */
export function WizardProgress({ current }: { current: 1 | 2 | 3 | 4 }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-1">
        {STEPS.map((s) => {
          const done = s.n < current;
          const active = s.n === current;
          const Icon = s.icon;
          return (
            <div key={s.n} className="flex flex-1 flex-col items-center gap-1 text-center">
              <span
                aria-current={active ? "step" : undefined}
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-base border-2 border-border font-mono text-sm font-bold shadow-hard-xs",
                  active ? "bg-[var(--vertical-primary)] text-[var(--vertical-text)]" : done ? "bg-leaf-deep text-surface" : "bg-surface text-ink-soft",
                )}
              >
                {done ? <Check className="size-4" aria-hidden /> : s.n}
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">
                <Icon className="size-3" aria-hidden />
                {s.label}
              </span>
            </div>
          );
        })}
      </div>
      <div className="h-2 w-full overflow-hidden rounded-base border-2 border-border bg-surface-dim">
        <div
          className="h-full bg-[var(--vertical-primary)] transition-[width] duration-300"
          style={{ width: `${(current / 4) * 100}%` }}
        />
      </div>
    </div>
  );
}
