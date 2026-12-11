"use client";

import { useState } from "react";
import { Droplets, Pause, Play, Thermometer } from "lucide-react";

import type { BrewStageModel } from "@/lib/cook/brew-stage";
import {
  StepIngredientsStrip,
  type StepIngredientChip,
} from "@/components/cook/cook-pixel-stage";
import { toPersianDigits } from "@/lib/design/numbers";
import { cn } from "@/lib/utils";

function formatNumber(val: number, isFa: boolean): string {
  const text = String(Math.round(val));
  return isFa ? toPersianDigits(text) : text;
}

/**
 * Technical Line-Art SVG vessel schematic for Brew Mode.
 *
 * Uses BYTE's crisp `#211a12` (`1.75px`) architectural strokes + `#f8f4ec` warm
 * paper grid + reactive liquid fill driven by `model.fillRatio`.
 * Additional brew hardware variants can be added as dedicated branches below.
 */
function BrewVesselBlueprint({
  model,
  paused,
}: {
  model: BrewStageModel;
  paused: boolean;
}) {
  const isPouring = !paused && (model.phase === "bloom" || model.phase === "pour" || model.phase === "rinse");
  const isHotActive = !paused && model.phase !== "grind";
  // Carafe interior liquid height (y ranges from bottom=128 up to max=88)
  const maxLiquidH = 38;
  const liquidH = Math.round(maxLiquidH * model.fillRatio);
  const liquidY = 128 - liquidH;

  // Extension slot for dedicated non-pour-over hardware schematics
  if (model.method === "french-press" || model.method === "cold-brew") {
    const pressOffset = model.phase === "press" || model.phase === "finish" ? 42 : 0;
    const tallH = Math.round(58 * model.fillRatio);
    const tallY = 126 - tallH;
    return (
      <svg
        viewBox="0 0 240 144"
        role="img"
        aria-hidden="true"
        className="mx-auto block max-h-44 w-full max-w-[20rem]"
      >
        <defs>
          <pattern id="brew-blueprint-grid" width="12" height="12" patternUnits="userSpaceOnUse">
            <path d="M 12 0 L 0 0 0 12" fill="none" stroke="#211a12" strokeOpacity="0.06" strokeWidth="0.75" />
          </pattern>
        </defs>
        <rect x="4" y="4" width="232" height="136" rx="4" fill="#f8f4ec" stroke="#211a12" strokeOpacity="0.18" strokeWidth="1" />
        <rect x="4" y="4" width="232" height="136" rx="4" fill="url(#brew-blueprint-grid)" />

        {/* Ruler calibration ticks */}
        <g stroke="#211a12" strokeOpacity="0.35" strokeWidth="1">
          <line x1="62" y1="68" x2="68" y2="68" />
          <line x1="62" y1="88" x2="68" y2="88" />
          <line x1="62" y1="108" x2="68" y2="108" />
        </g>

        {/* Vessel liquid */}
        <rect
          x="84"
          y={tallY}
          width="72"
          height={tallH}
          rx="2"
          fill="#a35d28"
          fillOpacity="0.82"
          className="transition-all duration-500"
        />

        {/* Grounds bed at bottom */}
        <rect x="85" y="118" width="70" height="8" rx="1" fill="#211a12" fillOpacity="0.22" />

        {/* Plunger rod + filter plate */}
        <g stroke="#211a12" strokeWidth="1.75" strokeLinecap="round" fill="none" className="transition-transform duration-500">
          <circle cx="120" cy={24 + pressOffset} r="4.5" fill="#eab032" />
          <line x1="120" y1={28.5 + pressOffset} x2="120" y2={62 + pressOffset} />
          <line x1="88" y1={62 + pressOffset} x2="152" y2={62 + pressOffset} strokeDasharray="3 2" />
        </g>

        {/* Glass beaker body + handle */}
        <g stroke="#211a12" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" fill="none">
          <path d="M 80 42 L 82 124 Q 82 128 86 128 L 154 128 Q 158 128 158 124 L 160 42" />
          <path d="M 76 42 L 164 42" />
          <path d="M 160 58 Q 178 58 178 78 L 178 96 Q 178 112 160 112" />
        </g>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 240 144"
      role="img"
      aria-hidden="true"
      className="mx-auto block max-h-44 w-full max-w-[20rem]"
    >
      <defs>
        <pattern id="brew-blueprint-grid" width="12" height="12" patternUnits="userSpaceOnUse">
          <path d="M 12 0 L 0 0 0 12" fill="none" stroke="#211a12" strokeOpacity="0.06" strokeWidth="0.75" />
        </pattern>
        <clipPath id="carafe-clip">
          <path d="M 94 74 L 84 122 Q 83 128 90 128 L 150 128 Q 157 128 156 122 L 146 74 Z" />
        </clipPath>
      </defs>

      {/* Warm paper technical backdrop */}
      <rect x="4" y="4" width="232" height="136" rx="4" fill="#f8f4ec" stroke="#211a12" strokeOpacity="0.18" strokeWidth="1" />
      <rect x="4" y="4" width="232" height="136" rx="4" fill="url(#brew-blueprint-grid)" />

      {/* Technical calibration scale ticks */}
      <g stroke="#211a12" strokeOpacity="0.4" strokeWidth="1">
        <line x1="66" y1="86" x2="74" y2="86" />
        <line x1="68" y1="98" x2="74" y2="98" />
        <line x1="66" y1="110" x2="74" y2="110" />
        <line x1="68" y1="122" x2="74" y2="122" />
      </g>

      {/* Gooseneck kettle spout + live water stream when blooming/pouring */}
      <g stroke="#211a12" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M 188 18 C 174 18, 168 30, 152 30" />
        <circle cx="192" cy="18" r="2.5" fill="#eab032" />
      </g>
      {isPouring && (
        <g>
          <path
            d="M 150 31 Q 134 33 122 46"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2"
            strokeDasharray="4 3"
            className={cn(!paused && "animate-pulse")}
          />
          <circle cx="120" cy="64" r="1.5" fill="#a35d28" className={cn(!paused && "animate-bounce")} />
          <line x1="120" y1="68" x2="120" y2={Math.max(78, liquidY)} stroke="#a35d28" strokeWidth="1.5" strokeDasharray="3 3" />
        </g>
      )}

      {/* Subtle steam lines during active hot phases */}
      {isHotActive && (
        <g stroke="#211a12" strokeOpacity="0.35" strokeWidth="1.25" strokeLinecap="round" fill="none">
          <path d="M 108 26 Q 105 20 109 14" />
          <path d="M 122 24 Q 125 18 121 12" />
        </g>
      )}

      {/* Brewed liquid inside lower glass carafe */}
      <g clipPath="url(#carafe-clip)">
        <rect
          x="78"
          y={liquidY}
          width="84"
          height={liquidH + 4}
          fill="#a35d28"
          fillOpacity="0.86"
          className="transition-all duration-500"
        />
        <line
          x1="82"
          y1={liquidY}
          x2="158"
          y2={liquidY}
          stroke="#eab032"
          strokeWidth="1.5"
        />
      </g>

      {/* Pour-over cone & filter bed */}
      <polygon points="103,48 137,48 124,62 116,62" fill="#d9c6a5" fillOpacity="0.55" />
      <g stroke="#211a12" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" fill="none">
        {/* Dripper cone */}
        <path d="M 88 30 L 152 30 L 128 64 L 112 64 Z" />
        {/* Dripper ribs (V60 blueprint detail) */}
        <line x1="100" y1="33" x2="115" y2="59" strokeOpacity="0.35" strokeWidth="1" />
        <line x1="140" y1="33" x2="125" y2="59" strokeOpacity="0.35" strokeWidth="1" />
        {/* Dripper base collar */}
        <line x1="94" y1="68" x2="146" y2="68" strokeWidth="2.5" />
        {/* Carafe outline */}
        <path d="M 94 70 L 84 122 Q 83 128 90 128 L 150 128 Q 157 128 156 122 L 146 70" />
        {/* Carafe handle */}
        <path d="M 149 82 Q 168 82 168 100 Q 168 116 155 116" />
        {/* Base scale plate */}
        <line x1="72" y1="131" x2="168" y2="131" strokeWidth="2" />
      </g>

      {/* Tiny signature pixel telemetry indicator */}
      <rect
        x="198"
        y="122"
        width="6"
        height="6"
        fill={model.timerRunning && !paused ? "#257a4c" : "#eab032"}
        stroke="#211a12"
        strokeWidth="1"
      />
    </svg>
  );
}

export function BrewLineStage({
  model,
  isFa,
  stepIngredients,
  onToggleIngredient,
  className,
}: {
  model: BrewStageModel;
  isFa: boolean;
  stepIngredients?: StepIngredientChip[];
  onToggleIngredient?: (index: number) => void;
  className?: string;
}) {
  const [paused, setPaused] = useState(false);
  const methodLabel = isFa ? model.methodMeta.labelFa : model.methodMeta.labelEn;
  const phaseLabel = isFa ? model.phaseMeta.labelFa : model.phaseMeta.labelEn;
  const grindLabel = isFa
    ? model.grindLabelFa || model.grindLabelEn
    : model.grindLabelEn || model.grindLabelFa;
  const toggleLabel = paused
    ? (isFa ? "پخش راهنمای دم‌آوری" : "Resume brew schematic")
    : (isFa ? "مکث راهنمای دم‌آوری" : "Pause brew schematic");

  return (
    <div
      data-brew-stage
      data-brew-method={model.method}
      data-brew-phase={model.phase}
      data-paused={paused ? "true" : undefined}
      className={cn(
        "overflow-hidden rounded-base border-2 border-border bg-cream shadow-hard-xs",
        className,
      )}
    >
      {/* Blueprint Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/80 bg-surface/95 px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden
            className={cn(
              "size-2 shrink-0 rounded-[1px] border border-border",
              model.timerRunning && !paused ? "bg-leaf animate-pulse" : "bg-mustard",
            )}
          />
          <span dir="ltr" className="shrink-0 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-ink-soft">
            {model.methodMeta.codeTag}
          </span>
          <span className="truncate font-body text-xs font-bold text-ink">
            {methodLabel} · {phaseLabel}
          </span>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {model.tempC !== undefined && (
            <span
              dir="ltr"
              className="inline-flex items-center gap-1 rounded-base border border-border/80 bg-cream px-1.5 py-0.5 font-mono text-[10px] font-bold text-brand-deep"
            >
              <Thermometer size={11} aria-hidden />
              {`${formatNumber(model.tempC, isFa)}°C`}
            </span>
          )}
          {model.ratioLabel && (
            <span
              dir="ltr"
              className="rounded-base border border-border/80 bg-cream px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink"
            >
              {isFa ? toPersianDigits(model.ratioLabel) : model.ratioLabel}
            </span>
          )}
          {grindLabel && (
            <span className="hidden rounded-base border border-line bg-surface-dim px-1.5 py-0.5 font-body text-[10px] font-semibold text-ink-soft sm:inline-block">
              {grindLabel}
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

      {/* Technical Line-Art SVG Schematic */}
      <div className="relative flex items-center justify-center bg-gradient-to-br from-crust/10 via-transparent to-mustard/10 px-3 py-2 sm:px-4">
        <BrewVesselBlueprint model={model} paused={paused} />

        {(model.waterAddedG !== undefined || model.cumulativeWaterG !== undefined) && (
          <div
            dir="ltr"
            className="pointer-events-none absolute end-2.5 bottom-2 flex items-center gap-1.5 rounded-base border border-border bg-surface/95 px-2 py-0.5 font-mono text-[10px] font-bold text-ink shadow-hard-xs"
          >
            <Droplets size={11} className="text-brand-deep" aria-hidden />
            {model.waterAddedG !== undefined && (
              <span>{`+${formatNumber(model.waterAddedG, isFa)}g`}</span>
            )}
            {model.cumulativeWaterG !== undefined && (
              <span className="text-ink-soft">
                {`/ ${formatNumber(model.cumulativeWaterG, isFa)}${model.totalWaterG !== undefined ? `/${formatNumber(model.totalWaterG, isFa)}` : ""}g`}
              </span>
            )}
          </div>
        )}
      </div>

      {stepIngredients && stepIngredients.length > 0 && (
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
