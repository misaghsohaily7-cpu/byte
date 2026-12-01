"use client";

import { Camera } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { WizardState } from "@/lib/creator-wizard";

/**
 * StepPreview (I5) — a card preview of the recipe as it will look, plus the
 * plain-language explanation of the review process.
 */
export function StepPreview({
  state,
  verticalName,
}: {
  state: WizardState;
  verticalName: string;
}) {
  const { basics } = state;
  return (
    <div className="space-y-4">
      <div className="overflow-hidden surface-raised">
        {basics.photo ? (
          <img src={basics.photo} alt="" className="h-48 w-full border-b-2 border-border object-cover" />
        ) : (
          <div className="flex h-48 items-center justify-center border-b-2 border-border bg-surface-dim" aria-hidden>
            <Camera className="size-10 text-ink-soft" />
          </div>
        )}
        <div className="space-y-2 p-4">
          <Badge
            variant="vertical"
            data-vertical={state.basics.vertical || "mustard"}
            className="text-[10px]"
          >
            {verticalName || state.basics.vertical}
          </Badge>
          <h2 dir="rtl" className="font-display text-2xl font-bold">
            {basics.titleFa || "—"}
          </h2>
          <p className="font-mono text-sm text-ink-soft">{basics.titleEn || "—"}</p>
          {basics.description && (
            <p className="mt-1 line-clamp-3 text-sm leading-6 text-ink-soft">{basics.description}</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
            <Badge variant="outline" className="text-[10px]">
              {state.ingredients.length} ingredient{state.ingredients.length === 1 ? "" : "s"}
            </Badge>
            <Badge variant="outline" className="text-[10px]">
              {state.steps.length} step{state.steps.length === 1 ? "" : "s"}
            </Badge>
          </div>
        </div>
      </div>

      <p className="rounded-base border-2 border-mustard bg-mustard/15 p-3 font-mono text-xs leading-relaxed text-crust">
        Your recipe will be reviewed by our team before publishing. We&apos;ll show it in your
        dashboard once it&apos;s approved.
      </p>
    </div>
  );
}
