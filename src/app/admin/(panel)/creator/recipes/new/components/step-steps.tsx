"use client";

import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";

import { PickMediaButton } from "@/components/admin/media-picker";
import { Textarea } from "@/components/ui/textarea";
import { addStep, moveStep, removeStep, updateStep, type WizardState } from "@/lib/creator-wizard";

/**
 * StepSteps (I5) — auto-numbered bilingual steps with an optional photo and
 * up/down reordering. NO timers, NO pro tips.
 */
export function StepSteps({
  state,
  setState,
}: {
  state: WizardState;
  setState: React.Dispatch<React.SetStateAction<WizardState>>;
}) {
  return (
    <div className="space-y-4">
      {state.steps.map((step, i) => (
        <div key={i} className="space-y-2 border-2 border-ink bg-surface p-3 shadow-hard-sm">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center border-2 border-ink bg-ink font-mono text-sm font-bold text-cream">
              {i + 1}
            </span>
            <div className="ms-auto flex gap-1">
              <button
                type="button"
                aria-label={`move step ${i + 1} up`}
                disabled={i === 0}
                onClick={() => setState((s) => moveStep(s, i, -1))}
                className="flex h-11 w-11 items-center justify-center border-2 border-ink bg-cream disabled:opacity-30"
              >
                <ArrowUp className="h-4 w-4" aria-hidden />
              </button>
              <button
                type="button"
                aria-label={`move step ${i + 1} down`}
                disabled={i === state.steps.length - 1}
                onClick={() => setState((s) => moveStep(s, i, 1))}
                className="flex h-11 w-11 items-center justify-center border-2 border-ink bg-cream disabled:opacity-30"
              >
                <ArrowDown className="h-4 w-4" aria-hidden />
              </button>
              <button
                type="button"
                aria-label={`remove step ${i + 1}`}
                disabled={state.steps.length <= 1}
                onClick={() => setState((s) => removeStep(s, i))}
                className="flex h-11 w-11 items-center justify-center border-2 border-ink bg-cream hover:bg-brand/10 disabled:opacity-30"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
          <Textarea
            dir="rtl"
            value={step.textFa}
            onChange={(e) => setState((s) => updateStep(s, i, { textFa: e.target.value }))}
            placeholder="مرحله را به فارسی بنویسید *"
            aria-label={`step ${i + 1} Persian text`}
            rows={3}
            maxLength={4000}
            className="border-2 border-ink bg-cream text-right text-sm"
          />
          <Textarea
            value={step.textEn}
            onChange={(e) => setState((s) => updateStep(s, i, { textEn: e.target.value }))}
            placeholder="Describe the step in English (optional)"
            aria-label={`step ${i + 1} English text`}
            rows={2}
            maxLength={4000}
            className="border-2 border-ink bg-cream text-sm"
          />
          <div className="flex items-center gap-3">
            {step.image ? (
              <div className="relative">
                <img src={step.image} alt="" className="h-20 w-28 border-2 border-ink object-cover" />
                <button
                  type="button"
                  onClick={() => setState((s) => updateStep(s, i, { image: null }))}
                  className="absolute end-1 top-1 border-2 border-ink bg-cream p-0.5"
                  aria-label={`remove photo for step ${i + 1}`}
                >
                  <X className="h-3 w-3" aria-hidden />
                </button>
              </div>
            ) : (
              <PickMediaButton label="add photo (optional)" onPick={(url) => setState((s) => updateStep(s, i, { image: url }))} />
            )}
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={() => setState((s) => addStep(s))}
        className="flex min-h-[48px] w-full items-center justify-center gap-2 border-2 border-dashed border-ink bg-surface font-mono text-xs font-bold uppercase tracking-widest hover:bg-[var(--vertical-muted)]"
      >
        <Plus className="h-4 w-4" aria-hidden /> Add another step
      </button>
    </div>
  );
}
