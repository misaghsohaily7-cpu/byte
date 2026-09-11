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
        "no-print flex flex-wrap items-center gap-x-3 gap-y-2 border-2 border-ink bg-surface px-4 py-3 shadow-hard-sm",
        className,
      )}
    >
      <span dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
        ضریب / SCALE
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        {presets.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => pick(p)}
            aria-pressed={value === p}
            dir="ltr"
            className={cn(
              "min-h-[34px] border-2 border-ink px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider shadow-hard-sm",
              value === p ? "bg-ink text-cream" : "bg-cream text-ink hover:bg-surface-dim",
            )}
          >
            ×{fmtFactor(p)}
          </button>
        ))}
      </div>
      <label className="ms-auto flex items-center gap-2">
        <input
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
          className="h-[34px] w-20 border-2 border-ink bg-cream px-2 text-center font-mono text-[11px] font-bold text-ink shadow-hard-sm"
        />
        <span dir="ltr" className="font-mono text-sm font-bold text-ink">
          ×{fmtFactor(value)}
        </span>
      </label>
    </div>
  );
}
