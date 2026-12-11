"use client";

import { useState } from "react";
import { Check, Flame, Pause, Play, Thermometer } from "lucide-react";

import {
  COOK_PIXEL_SCENES,
  type CookPixelSceneId,
  type CookPixelSceneMeta,
  type CookPixelTone,
  type CookStepCues,
} from "@/lib/cook/pixel-scene";
import type { IngredientPixelId } from "@/lib/cook/ingredient-pixel";
import { CookPixelSprite } from "@/components/cook/cook-pixel-sprites";
import { IngredientPixelIcon } from "@/components/cook/ingredient-pixel-icon";
import { toPersianDigits } from "@/lib/design/numbers";
import { cn } from "@/lib/utils";

export interface StepIngredientChip {
  index: number;
  name: string;
  amountText: string;
  iconId: IngredientPixelId;
  checked: boolean;
}

const TONE_DOT_CLASS: Record<CookPixelTone, string> = {
  heat: "bg-brand animate-pulse",
  warm: "bg-mustard",
  cool: "bg-[#38bdf8]",
  brew: "bg-crust",
  fresh: "bg-leaf",
};

const TONE_CANVAS_TINT: Record<CookPixelTone, string> = {
  heat: "from-brand/10 via-transparent to-mustard/10",
  warm: "from-mustard/15 via-transparent to-crust/10",
  cool: "from-[#38bdf8]/15 via-transparent to-leaf/10",
  brew: "from-crust/15 via-transparent to-mustard/10",
  fresh: "from-leaf/12 via-transparent to-mustard/10",
};

function heatLabel(heat: NonNullable<CookStepCues["heatLevel"]>, isFa: boolean): string {
  if (heat === "low") return isFa ? "شعله ملایم" : "Low heat";
  if (heat === "high") return isFa ? "حرارت بالا" : "High heat";
  return isFa ? "حرارت متوسط" : "Medium heat";
}

export function CookPixelStage({
  scene,
  sceneId,
  isFa,
  variant = "stage",
  timerRunning = false,
  waterAdded,
  cues,
  stepIngredients,
  onToggleIngredient,
  className,
}: {
  scene?: CookPixelSceneMeta;
  sceneId?: CookPixelSceneId;
  isFa: boolean;
  variant?: "stage" | "compact";
  timerRunning?: boolean;
  waterAdded?: number;
  cues?: CookStepCues;
  stepIngredients?: StepIngredientChip[];
  onToggleIngredient?: (index: number) => void;
  className?: string;
}) {
  const [paused, setPaused] = useState(false);
  const resolved = scene ?? COOK_PIXEL_SCENES[sceneId ?? "serve"];
  const title = isFa ? resolved.labelFa : resolved.labelEn;
  const toggleLabel = paused
    ? (isFa ? "پخش انیمیشن مرحله" : "Play step animation")
    : (isFa ? "مکث انیمیشن مرحله" : "Pause step animation");
  const donenessText = isFa ? cues?.donenessFa : cues?.donenessEn;
  const displayTemp = cues?.temperatureLabel
    ? (isFa ? toPersianDigits(cues.temperatureLabel) : cues.temperatureLabel)
    : undefined;
  const hasCues = Boolean(displayTemp || cues?.heatLevel || donenessText);
  const hasStepIngredients = Boolean(stepIngredients && stepIngredients.length > 0);

  if (variant === "compact") {
    return (
      <div
        data-paused={paused ? "true" : undefined}
        data-heat={cues?.heatLevel}
        className={cn(
          "cook-pixel-stage rounded-base border-2 border-border bg-cream/90 px-3 py-2 shadow-hard-xs",
          className,
        )}
      >
        <div className="flex w-full items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="w-20 shrink-0 overflow-hidden rounded-base border border-border bg-surface sm:w-24">
              <CookPixelSprite sceneId={resolved.id} className="block aspect-[5/3] w-full" />
            </div>
            <div className="min-w-0 text-start">
              <p dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-ink-soft">
                {resolved.codeTag}
              </p>
              <p className="truncate font-body text-xs font-bold text-ink sm:text-sm">
                {title}
              </p>
              {hasCues && (
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {displayTemp && (
                    <span dir="ltr" className="inline-flex items-center gap-0.5 rounded-base border border-border/70 bg-surface px-1.5 py-0.5 font-mono text-[10px] font-bold text-brand-deep">
                      <Thermometer size={11} aria-hidden />
                      {displayTemp}
                    </span>
                  )}
                  {cues?.heatLevel && (
                    <span className="inline-flex items-center gap-0.5 rounded-base border border-border/70 bg-surface px-1.5 py-0.5 font-body text-[10px] font-semibold text-ink">
                      <Flame size={11} className="text-brand" aria-hidden />
                      {heatLabel(cues.heatLevel, isFa)}
                    </span>
                  )}
                  {donenessText && (
                    <span className="rounded-base border border-line bg-surface-dim px-1.5 py-0.5 font-body text-[10px] font-medium text-ink-soft">
                      {donenessText}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPaused((prev) => !prev)}
            aria-pressed={paused}
            aria-label={toggleLabel}
            title={toggleLabel}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-base border border-border/80 bg-surface text-ink transition-colors hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {paused ? <Play size={13} aria-hidden /> : <Pause size={13} aria-hidden />}
          </button>
        </div>

        {hasStepIngredients && stepIngredients && (
          <StepIngredientsStrip
            items={stepIngredients}
            isFa={isFa}
            onToggle={onToggleIngredient}
          />
        )}
      </div>
    );
  }

  return (
    <div
      data-paused={paused ? "true" : undefined}
      data-heat={cues?.heatLevel}
      className={cn(
        "cook-pixel-stage overflow-hidden rounded-base border-2 border-border bg-cream shadow-hard-xs",
        className,
      )}
    >
      {/* Retro arcade header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/80 bg-surface/90 px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden
            className={cn(
              "size-2 shrink-0 rounded-[1px] border border-border",
              timerRunning ? "bg-brand animate-pulse" : TONE_DOT_CLASS[resolved.tone],
            )}
          />
          <span dir="ltr" className="shrink-0 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-ink-soft">
            {resolved.codeTag}
          </span>
          <span className="truncate font-body text-xs font-bold text-ink">
            {title}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {displayTemp && (
            <span
              dir="ltr"
              className="inline-flex items-center gap-1 rounded-base border border-border/80 bg-cream px-1.5 py-0.5 font-mono text-[10px] font-bold text-brand-deep"
            >
              <Thermometer size={11} aria-hidden />
              {displayTemp}
            </span>
          )}
          {cues?.heatLevel && (
            <span className="inline-flex items-center gap-1 rounded-base border border-border/80 bg-cream px-1.5 py-0.5 font-body text-[10px] font-bold text-ink">
              <Flame size={11} className="text-brand" aria-hidden />
              {heatLabel(cues.heatLevel, isFa)}
            </span>
          )}
          {timerRunning && (
            <span
              dir="ltr"
              className="rounded-base border border-border bg-brand px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-surface"
            >
              {isFa ? "در حال اجرا" : "LIVE"}
            </span>
          )}
          <button
            type="button"
            onClick={() => setPaused((prev) => !prev)}
            aria-pressed={paused}
            aria-label={toggleLabel}
            title={toggleLabel}
            className="inline-flex size-7 items-center justify-center rounded-base border border-border/75 bg-cream text-ink transition-colors hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {paused ? <Play size={12} aria-hidden /> : <Pause size={12} aria-hidden />}
          </button>
        </div>
      </div>

      {/* 40×24 animated pixel-art kitchen diorama stage */}
      <div
        className={cn(
          "relative flex items-center justify-center overflow-hidden bg-gradient-to-br px-2 py-1.5 sm:px-4 sm:py-2",
          TONE_CANVAS_TINT[resolved.tone],
        )}
      >
        <CookPixelSprite
          sceneId={resolved.id}
          className="mx-auto block aspect-[5/3] max-h-40 w-full max-w-[18.5rem] sm:max-h-44 sm:max-w-[20.5rem]"
        />

        {donenessText && (
          <span className="pointer-events-none absolute start-2.5 bottom-2 rounded-base border border-border bg-surface/95 px-2 py-0.5 font-body text-[10px] font-bold text-ink shadow-hard-xs">
            {isFa ? `نشانه: ${donenessText}` : `Look for: ${donenessText}`}
          </span>
        )}

        {waterAdded !== undefined && (
          <span
            dir="ltr"
            className="pointer-events-none absolute end-2.5 bottom-2 rounded-base border border-border bg-surface/95 px-2 py-0.5 font-mono text-[10px] font-bold text-ink shadow-hard-xs"
          >
            +{isFa ? toPersianDigits(String(Math.round(waterAdded))) : Math.round(waterAdded)}g H2O
          </span>
        )}
      </div>

      {hasStepIngredients && stepIngredients && (
        <StepIngredientsStrip
          items={stepIngredients}
          isFa={isFa}
          onToggle={onToggleIngredient}
          framed
        />
      )}
    </div>
  );
}

export function StepIngredientsStrip({
  items,
  isFa,
  onToggle,
  framed = false,
}: {
  items: StepIngredientChip[];
  isFa: boolean;
  onToggle?: (index: number) => void;
  framed?: boolean;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", framed ? "border-t border-line/80 bg-surface/75 px-3 py-2" : "mt-2 border-t border-line/60 pt-2")}>
      <span className="font-body text-[10px] font-bold text-ink-soft">
        {isFa ? "مواد این مرحله:" : "In this step:"}
      </span>
      {items.map((item) => {
        const inner = (
          <>
            <span className="flex size-5 shrink-0 items-center justify-center rounded-[3px] border border-border/60 bg-cream">
              <IngredientPixelIcon iconId={item.iconId} className="cook-ing-icon size-4" />
            </span>
            <span className={cn("font-body text-[11px] font-semibold", item.checked && "line-through opacity-70")}>
              {item.name}
            </span>
            {item.amountText && (
              <span dir="ltr" className="font-mono text-[10px] font-bold text-ink-soft">
                {item.amountText}
              </span>
            )}
            {item.checked && <Check size={12} strokeWidth={3} className="text-brand-deep" aria-hidden />}
          </>
        );

        if (!onToggle) {
          return (
            <span
              key={`step-ing-${item.index}`}
              className="inline-flex items-center gap-1.5 rounded-base border border-line bg-surface px-2 py-1 text-ink"
            >
              {inner}
            </span>
          );
        }

        return (
          <button
            key={`step-ing-${item.index}`}
            type="button"
            aria-pressed={item.checked}
            onClick={() => onToggle(item.index)}
            className={cn(
              "inline-flex !min-h-7 items-center gap-1.5 rounded-base border px-2 py-0.5 !shadow-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              item.checked
                ? "border-border/60 bg-surface-dim text-ink-soft"
                : "border-border/80 bg-surface text-ink hover:bg-mustard/25",
            )}
          >
            {inner}
          </button>
        );
      })}
    </div>
  );
}
