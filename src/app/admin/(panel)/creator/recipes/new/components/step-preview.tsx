"use client";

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
      <div className="overflow-hidden border-2 border-ink bg-surface shadow-hard">
        {basics.photo ? (
          <img src={basics.photo} alt="" className="h-48 w-full border-b-2 border-ink object-cover" />
        ) : (
          <div className="flex h-48 items-center justify-center border-b-2 border-ink bg-surface-dim text-4xl" aria-hidden>
            📷
          </div>
        )}
        <div className="space-y-2 p-4">
          <span
            data-vertical={state.basics.vertical || "mustard"}
            className="inline-block border-2 border-ink bg-[var(--vertical-primary)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--vertical-text)]"
          >
            {verticalName || state.basics.vertical}
          </span>
          <h2 dir="rtl" className="font-display text-2xl font-bold">
            {basics.titleFa || "—"}
          </h2>
          <p className="font-mono text-sm text-ink-soft">{basics.titleEn || "—"}</p>
          {basics.description && (
            <p className="mt-1 line-clamp-3 text-sm leading-6 text-ink-soft">{basics.description}</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
            <span className="border-2 border-ink px-2 py-0.5">
              {state.ingredients.length} ingredient{state.ingredients.length === 1 ? "" : "s"}
            </span>
            <span className="border-2 border-ink px-2 py-0.5">
              {state.steps.length} step{state.steps.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>
      </div>

      <p className="border-2 border-mustard bg-mustard/15 p-3 font-mono text-xs leading-relaxed text-crust">
        Your recipe will be reviewed by our team before publishing. We&apos;ll show it in your
        dashboard once it&apos;s approved.
      </p>
    </div>
  );
}
