"use client";

/**
 * UX1 — the ONE scale multiplier used by every BYTE calculator (tools AND
 * the in-recipe SCALE.SYS). Retro chip row + free-entry number input;
 * the control itself is .no-print everywhere (results print, controls don't).
 *
 * Bilingual by design: the label carries both languages ("ضریب / SCALE"),
 * chips show the language-neutral ×N, aria labels follow the active UI
 * language.
 */

import { useState } from "react";
import { useLanguage } from "@/context/language-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface ScaleMultiplierProps {
  value: number;
  onChange: (next: number) => void;
  /** quick chips — default [0.5, 1, 2, 3] */
  presets?: number[];
  min?: number;
  max?: number;
  step?: number;
  className?: string;
}

const fmtFactor = (n: number): string =>
  Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);

export function ScaleMultiplier({
  value,
  onChange,
  presets = [0.5, 1, 2, 3],
  min = 0.25,
  max = 10,
  step = 0.25,
  className,
}: ScaleMultiplierProps) {
  const { isFa } = useLanguage();
  const [draft, setDraft] = useState(() => fmtFactor(value));

  const clamp = (n: number) => Math.min(max, Math.max(min, n));

  function pick(p: number) {
    setDraft(fmtFactor(p));
    onChange(p);
  }

  function onDraftChange(next: string) {
    setDraft(next);
    const parsed = Number(next.replace(",", "."));
    if (Number.isFinite(parsed) && next.trim() !== "") onChange(clamp(parsed));
  }

  return (
    <div
      role="group"
      aria-label={isFa ? "ضریب مقیاس" : "Scale multiplier"}
      className={cn(
        "no-print flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-2 rounded-base border-2 border-border bg-secondary-background px-3 py-2.5 shadow-hard-sm sm:px-4 sm:py-3",
        className,
      )}
    >
      <span dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
        ضریب / SCALE
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        {presets.map((p) => (
          <Button
            key={p}
            type="button"
            size="sm"
            variant={value === p ? "ink" : "outline"}
            onClick={() => pick(p)}
            aria-pressed={value === p}
            dir="ltr"
            className="min-h-10 h-10 sm:min-h-[34px] sm:h-[34px] px-2.5 text-[11px]"
          >
            ×{fmtFactor(p)}
          </Button>
        ))}
      </div>
      <label className="ms-auto flex max-w-full items-center gap-2">
        <Input
          type="number"
          inputMode="decimal"
          dir="ltr"
          aria-label={isFa ? "ضریب دلخواه" : "Custom multiplier"}
          min={min}
          max={max}
          step={step}
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onBlur={() => setDraft(fmtFactor(value))}
          className="h-[34px] w-20 bg-cream px-2 text-center font-mono text-[11px] font-bold"
        />
        <span dir="ltr" className="font-mono text-sm font-bold text-ink">
          ×{fmtFactor(value)}
        </span>
      </label>
    </div>
  );
}
