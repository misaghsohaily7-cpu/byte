"use client";

import { useState } from "react";
import { Check, Timer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
        className={`absolute inset-0 origin-top bg-mustard transition-transform duration-300 ease-out motion-reduce:transition-none ${checked ? "scale-y-100" : "scale-y-0"}`}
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
    <li className={cn("relative print-avoid-break", !isLast && (sequence ? "pb-4" : "pb-2.5"))}>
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
          "group relative z-10 flex min-h-12 w-full max-w-full overflow-hidden cursor-pointer items-center gap-2 rounded-base border-2 px-2.5 py-2.5 text-start transition-all duration-[var(--dur-key)] sm:gap-3 sm:px-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          checked
            ? "translate-x-[var(--byte-press-sm-x)] translate-y-[var(--byte-press-sm-y)] border-border/55 bg-surface-dim/85 text-ink-soft shadow-none hover:bg-surface-dim"
            : "border-border bg-surface text-ink shadow-hard-sm hover:bg-cream active:translate-x-[var(--byte-press-sm-x)] active:translate-y-[var(--byte-press-sm-y)] active:shadow-none",
          checked && bounceOnCheck && "step-row-bounce",
        )}
      >
        {/* tactile Neobrutalism checkbox — snaps and settles when checked */}
        <span
          aria-hidden
          className={cn(
            "self-center flex h-6 w-6 shrink-0 items-center justify-center rounded-base border-2 border-border transition-colors duration-[var(--dur-key)]",
            checked
              ? "bg-mustard text-ink-on-accent shadow-none"
              : "bg-cream text-ink shadow-hard-xs group-hover:bg-mustard/25",
            checked && bounceOnCheck && "checklist-box-pop",
          )}
        >
          <Check
            strokeWidth={3.5}
            className={cn(
              "h-4 w-4 transition-transform duration-[var(--dur-key)] ease-out",
              checked ? "scale-100 opacity-100" : "scale-50 opacity-0",
            )}
          />
        </span>

        {/* step number — mono, data not decoration */}
        <span
          dir="ltr"
          className={cn(
            "w-5 shrink-0 font-mono text-xs font-bold transition-colors sm:w-7",
            checked ? "text-ink-soft/75" : "text-ink-soft",
          )}
        >
          {String(index + 1).padStart(2, "0")}
        </span>

        {/* text + chips */}
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block max-w-[75ch] break-words [overflow-wrap:anywhere] text-sm leading-7 transition-colors duration-[var(--dur-key)] sm:text-base sm:leading-8",
              sequence && "text-justify [text-justify:inter-word] [text-align-last:start]",
              checked ? "text-ink-soft line-through decoration-2 decoration-ink-soft/75" : "text-ink",
            )}
          >
            {text}
          </span>

          {/* Rail E9 Win 4 — optional step photo (prints with the recipe) */}
          {image ? (
            <img
              src={image}
              alt=""
              width={640}
              height={480}
              loading="lazy"
              decoding="async"
              className="mt-3 h-auto max-h-64 w-full max-w-md rounded-base border-2 border-border object-cover shadow-hard-sm"
            />
          ) : null}

          {(typeof timerMin === "number" || proTip) && (
            <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {typeof timerMin === "number" && (
                <Badge
                  variant="outline"
                  size="sm"
                  dir={isFa ? "rtl" : "ltr"}
                  className="gap-1 bg-cream text-ink"
                >
                  <Timer className="h-3 w-3" aria-hidden />
                  {isFa
                    ? formatRecipeDuration(timerMin, true)
                    : formatRecipeDuration(timerMin, false).toUpperCase()}
                </Badge>
              )}
              {proTip && (
                <Badge variant="mustard" size="xs" dir="ltr" className="font-pixel text-[9px] leading-normal">
                  PRO
                </Badge>
              )}
            </span>
          )}
        </span>

        {/* calculator gram readouts etc. */}
        {endSlot && <span className="max-w-[44%] shrink-0 self-center text-end">{endSlot}</span>}
      </button>
    </li>
  );
}
