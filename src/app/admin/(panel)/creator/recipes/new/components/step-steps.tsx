"use client";

import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";

import { PickMediaButton } from "@/components/admin/media-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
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
        <Surface key={i} variant="raised-sm" className="space-y-2 p-3">
          <div className="flex items-center gap-2">
            <Badge variant="solidBrand" size="sm" className="h-8 w-8 justify-center font-mono text-sm" data-number-locale="latin">
              {i + 1}
            </Badge>
            <div className="ms-auto flex gap-2">
              <Button
                type="button"
                size="icon"
                variant="outline"
                aria-label={`move step ${i + 1} up`}
                disabled={i === 0}
                onClick={() => setState((s) => moveStep(s, i, -1))}
              >
                <ArrowUp className="h-4 w-4" aria-hidden />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="outline"
                aria-label={`move step ${i + 1} down`}
                disabled={i === state.steps.length - 1}
                onClick={() => setState((s) => moveStep(s, i, 1))}
              >
                <ArrowDown className="h-4 w-4" aria-hidden />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="destructive"
                aria-label={`remove step ${i + 1}`}
                disabled={state.steps.length <= 1}
                onClick={() => setState((s) => removeStep(s, i))}
              >
                <X className="h-4 w-4" aria-hidden />
              </Button>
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
            className="text-right"
          />
          <Textarea
            value={step.textEn}
            onChange={(e) => setState((s) => updateStep(s, i, { textEn: e.target.value }))}
            placeholder="Describe the step in English (optional)"
            aria-label={`step ${i + 1} English text`}
            rows={2}
            maxLength={4000}
          />
          <div className="flex items-center gap-3">
            {step.image ? (
              <div className="relative">
                <img src={step.image} alt="" className="h-20 w-28 rounded-base border-2 border-border object-cover" />
                <Button
                  type="button"
                  size="icon"
                  variant="destructive"
                  onClick={() => setState((s) => updateStep(s, i, { image: null }))}
                  className="absolute end-1 top-1"
                  aria-label={`remove photo for step ${i + 1}`}
                >
                  <X className="h-4 w-4" aria-hidden />
                </Button>
              </div>
            ) : (
              <PickMediaButton label="add photo (optional)" onPick={(url) => setState((s) => updateStep(s, i, { image: url }))} />
            )}
          </div>
        </Surface>
      ))}

      <Button
        type="button"
        variant="outline"
        onClick={() => setState((s) => addStep(s))}
        className="min-h-[48px] w-full border-dashed"
      >
        <Plus className="h-4 w-4" aria-hidden /> Add another step
      </Button>
    </div>
  );
}
