"use client";

import { useState } from "react";
import { Check, Timer } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatRecipeDuration } from "@/lib/recipe-family-summary";

export interface StepChecklistRowProps {
  /** zero-based — displayed as 01, 02, … */
  index: number;
  text: string;
  checked: boolean;
  onToggle: () => void;
  /** leaves no trailing space after the final row */
  isLast?: boolean;
  /** draw the connector used by the recipe-method sequence timeline */
  sequence?: boolean;
  /** optional duration in whole minutes — mono TIMER chip */
  timerMin?: number;
  /** locale for the timer chip; defaults to the existing English label */
  isFa?: boolean;
  /** PRO tip — mono pixel badge (flag stored now, gated in CHANGE 7) */
  proTip?: boolean;
  /** Rail E9 Win 4 — optional step photo (media-library URL) */
  image?: string;
  /** accessible label for the toggle, e.g. "Mark this step done" */
  checkLabel?: string;
  /** extra right-side mono slot — the dough calculator reuses rows
      for ingredient lines and passes the live gram readout here */
  endSlot?: React.ReactNode;
}

/** Connector from this step's checkbox to the next one; fill follows completion. */
export function StepSequenceConnector({ checked, isLast = false }: { checked: boolean; isLast?: boolean }) {
  if (isLast) return null;
  return (
    <span
      aria-hidden
      data-step-sequence-connector
      className="pointer-events-none absolute start-[23px] top-[calc(50%_-_10px)] bottom-[calc(10px_-_50%)] z-0 w-0.5 bg-line sm:start-[27px]"
    >
      <span
        className={`absolute inset-0 origin-top bg-leaf-deep transition-transform duration-300 ease-out motion-reduce:transition-none ${checked ? "scale-y-100" : "scale-y-0"}`}
      />
    </span>
  );
}

/**
 * BYTE CHECKLIST.ROW — one tickable line of a checklist.
 * The whole row is one big button (≥44px touch target): clicking it
 * ticks the pixel checkbox, strikes the text through and plays the
 * physical press animation (140ms — reduced-motion snaps instantly).
 *
 * Reusable by design: the variation METHOD timeline uses text+timer+PRO,
 * the dough calculator reuses the same row for its ingredient lines
 * (endSlot carries the gram readout).
 */
export function StepChecklistRow({
  index,
  text,
  checked,
  onToggle,
  isLast = false,
  sequence = false,
  timerMin,
  isFa = false,
  proTip = false,
  image,
  checkLabel,
  endSlot,
}: StepChecklistRowProps) {
  const [bounceOnCheck, setBounceOnCheck] = useState(false);

  return (
    <li className={cn("relative print-avoid-break", !isLast && "pb-5")}>
      {sequence && <StepSequenceConnector checked={checked} isLast={isLast} />}
      <button
        type="button"
        onClick={() => {
          setBounceOnCheck(!checked);
          onToggle();
        }}
        aria-pressed={checked}
        aria-label={checkLabel ? `${checkLabel} — ${index + 1}` : undefined}
        className={cn(
          "group relative z-10 flex min-h-11 w-full items-center gap-2.5 px-3 text-start sm:gap-3 sm:px-4",
          checked && bounceOnCheck && "step-row-bounce",
        )}
      >
        {/* compact checkbox — the full row remains the touch target */}
        <span
          aria-hidden
          className={cn(
            "self-center flex h-6 w-6 shrink-0 items-center justify-center border-2 border-ink transition-colors duration-[var(--dur-key)]",
            checked ? "bg-leaf-deep text-surface" : "bg-cream group-hover:bg-surface-dim",
          )}
        >
          <Check
            strokeWidth={3.5}
            className={cn(
              "h-4 w-4 transition-opacity duration-[var(--dur-key)]",
              checked ? "opacity-100" : "opacity-0",
            )}
          />
        </span>

        {/* step number — mono, data not decoration */}
        <span
          dir="ltr"
          className={cn(
            "w-7 shrink-0 font-mono text-xs font-bold transition-colors",
            checked ? "text-line" : "text-ink-soft",
          )}
        >
          {String(index + 1).padStart(2, "0")}
        </span>

        {/* text + chips */}
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block max-w-[75ch] leading-8 text-ink-soft transition-colors duration-[var(--dur-key)]",
              checked && "text-line line-through decoration-2",
            )}
          >
            {text}
          </span>

          {/* Rail E9 Win 4 — optional step photo (prints with the recipe) */}
          {image ? (
            <img
              src={image}
              alt=""
              loading="lazy"
              className="mt-3 max-h-64 w-full max-w-md border-2 border-ink object-cover"
            />
          ) : null}

          {(typeof timerMin === "number" || proTip) && (
            <span className="mt-1 flex flex-wrap items-center gap-1.5">
              {typeof timerMin === "number" && (
                <span
                  dir={isFa ? "rtl" : "ltr"}
                  className="inline-flex items-center gap-1 border-2 border-ink bg-cream px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-widest text-ink"
                >
                  <Timer className="h-3 w-3" aria-hidden />
                  {isFa
                    ? formatRecipeDuration(timerMin, true)
                    : formatRecipeDuration(timerMin, false).toUpperCase()}
                </span>
              )}
              {proTip && (
                <span className="border-2 border-ink bg-mustard px-1.5 py-0.5 font-pixel text-[8px] leading-none text-ink-on-accent">
                  PRO
                </span>
              )}
            </span>
          )}
        </span>

        {/* calculator gram readouts etc. */}
        {endSlot && <span className="shrink-0 self-center">{endSlot}</span>}
      </button>
    </li>
  );
}
