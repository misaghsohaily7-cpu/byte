"use client";
import { effectiveServings } from "@/lib/recipe-portions";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  CookingPot,
  GlassWater,
  Heart,
  Languages,
  ListChecks,
  MessageSquare,
  Moon,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Share2,
  Sun,
  Timer,
  Wheat,
  Wrench,
  X,
} from "lucide-react";

import { type RecipeFamily, useContent } from "@/data/client";
import { useLanguage } from "@/context/language-context";
import { useOptionalFavorites } from "@/context/favorites-context";
import { logCookCompletion, saveCookNote } from "@/lib/kitchen-activity";
import { CALCULATORS } from "@/lib/tools/calculator-registry";
import { useTheme } from "@/components/system/theme-provider";
import { useToast } from "@/hooks/use-toast";
import { toPersianDigits } from "@/lib/design/numbers";
import { formatRecipeDuration } from "@/lib/recipe-family-summary";
import { cn } from "@/lib/utils";
import {
  formatAmount,
  formatPieces,
  hasFormula,
  scaleIngredients,
  type CookFormula,
  type ScaledRow,
  type ScaleTarget,
} from "@/lib/cook/scaler";
import {
  createTimer,
  formatClock,
  isComplete,
  reduceTimers,
  type CookTimer,
} from "@/lib/cook/cook-timer";
import { stepKeyIntent } from "@/lib/cook/tap-zone";
import { variationHref } from "@/lib/cook/links";
import { inferStepModeStage, inferStepTiming } from "@/lib/cook/step-inference";
import { extractStepCues, resolveCookPixelScene } from "@/lib/cook/pixel-scene";
import { matchStepIngredients, resolveIngredientPixel } from "@/lib/cook/ingredient-pixel";
import { CookPixelStage, type StepIngredientChip } from "@/components/cook/cook-pixel-stage";
import { BrewLineStage } from "@/components/cook/brew-line-stage";
import { buildBrewStageModel, computeTotalBrewWaterG } from "@/lib/cook/brew-stage";
import { CookStoryCardButton } from "@/components/cook/cook-story-card-button";
import { IngredientPixelIcon } from "@/components/cook/ingredient-pixel-icon";
import { convertQuantity, formatConvertedAmount, isUnitKey, UNITS } from "@/lib/units";
import { MeasureUnitPicker, type MeasureDisplayUnit } from "@/components/recipe/measure-unit-picker";
import { useIngredientProgress, useStepProgress } from "@/hooks/use-step-progress";
import {
  guidedModeDoneHeadline,
  guidedModeFinishLabel,
  guidedModeHref,
  guidedModeLabel,
  guidedModeQuickTimerPresets,
  guidedModeStartLabel,
  guidedScaleFactor,
  modeStageLabel,
  scaledWaterAdd,
  stepDurationSeconds,
  type GuidedMode,
} from "@/lib/cook/guided-mode";
import { memberProfileHref } from "@/lib/username";
import { acquireWakeLock, releaseWakeLock, wakeLockSupported, type WakeLockSentinelLike } from "@/lib/cook/wake-lock";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Variation = RecipeFamily["variations"][number];
type Phase = "prep" | "cook" | "done";

const numberText = (value: number | string, isFa: boolean) =>
  isFa ? toPersianDigits(String(value)) : String(value);
const clockText = (seconds: number, isFa: boolean) => numberText(formatClock(seconds), isFa);
const buttonBase =
  "pressable inline-flex min-h-12 max-w-full items-center justify-center gap-2 whitespace-normal break-words text-center leading-snug rounded-base border-2 border-border px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-45";

export function effectiveStepTiming(step: Variation["steps"][number]): { seconds?: number; inferred: boolean } {
  const explicit = stepDurationSeconds(step);
  if (explicit !== undefined) return { seconds: explicit, inferred: false };
  const guessed = inferStepTiming(step);
  if (guessed.duration_seconds) return { seconds: guessed.duration_seconds, inferred: true };
  if (guessed.timer_min) return { seconds: guessed.timer_min * 60, inferred: true };
  return { inferred: false };
}

function formatScaledIngredient(
  row: ScaledRow,
  ingredient: ReturnType<ReturnType<typeof useContent>["getIngredient"]>,
  displayUnit: MeasureDisplayUnit,
  isFa: boolean,
) {
  const targetUnit = displayUnit === "mass" ? "g" : displayUnit === "cup" ? "cup" : "ml";
  const converted = convertQuantity(row.scaled, row.displayUnit, targetUnit, {
    densityGperMl: ingredient?.density_g_per_ml,
    cupWeightG: ingredient?.cup_weight_g,
    pieceWeightG: ingredient?.piece_weight_g,
  });
  const isPiece = !converted && (row.displayUnit === "piece" || row.displayUnit === "pcs");
  const shownAmount = !converted
    ? isPiece
      ? formatPieces(row.scaled)
      : formatAmount(row.scaled)
    : formatConvertedAmount(converted.amount, converted.unit);
  const amount = numberText(shownAmount, isFa);
  const rawUnit = isFa && isUnitKey(row.displayUnit) ? UNITS[row.displayUnit].fa : row.displayUnit;
  const shownUnit = !converted ? rawUnit : isFa ? UNITS[converted.unit].fa : UNITS[converted.unit].en;
  return {
    amount,
    shownUnit,
    approximate: Boolean(converted?.approximate),
  };
}

export function CookScreen({ recipe, variation }: { recipe: RecipeFamily; variation: Variation }) {
  return <GuidedModeScreen recipe={recipe} variation={variation} guidedMode="cook" availableModes={["cook"]} />;
}

export function GuidedModeScreen({
  recipe,
  variation,
  guidedMode,
  availableModes,
}: {
  recipe: RecipeFamily;
  variation: Variation;
  guidedMode: GuidedMode;
  availableModes: GuidedMode[];
}) {
  const { isFa, toggle: toggleLanguage } = useLanguage();
  const { theme, toggle: toggleTheme } = useTheme();
  const { toast } = useToast();
  const router = useRouter();
  const dir = isFa ? "rtl" : "ltr";
  const modeName = guidedModeLabel(guidedMode, isFa);
  const ModeIcon = guidedMode === "bake" ? Wheat : guidedMode === "brew" ? Coffee : guidedMode === "mix" ? GlassWater : CookingPot;

  const [phase, setPhase] = useState<Phase>("prep");
  const [stepIndex, setStepIndex] = useState(0);
  const [displayUnit, setDisplayUnit] = useState<MeasureDisplayUnit>("mass");
  const [mobileIngredientsOpen, setMobileIngredientsOpen] = useState(false);
  const [desktopIngredientsOpen, setDesktopIngredientsOpen] = useState(true);
  const [quickTimerMenuOpen, setQuickTimerMenuOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [timerShelfOpen, setTimerShelfOpen] = useState(false);
  const [wake, setWake] = useState(false);
  const wakeRef = useRef<WakeLockSentinelLike>(null);
  const prevComplete = useRef(0);
  const titleTimeout = useRef<number | null>(null);
  const titleBeforeAlert = useRef<string | null>(null);

  const formula: CookFormula = useMemo(
    () => ({
      measureMode: variation.measure_mode ?? "bakers",
      servings: effectiveServings(variation, { servings: recipe.servings }) ?? 4,
      targetPieces: variation.formula.target.pieces,
      targetWeightPerPieceG: variation.formula.target.weight_per_piece_g,
      rows: variation.formula.items.map((item) => ({
        ingredient: item.ingredient,
        amount: item.bakers_pct,
        unit: item.unit,
        isFlour: item.is_flour,
        isWater: item.is_water,
      })),
    }),
    [recipe.servings, variation],
  );

  const hasRows = hasFormula(formula);
  const [target, setTarget] = useState<ScaleTarget>({
    servings: formula.servings ?? 4,
    pieces: formula.targetPieces || 1,
    weightPerPieceG: formula.targetWeightPerPieceG || 500,
    cups: 1,
  });
  const scaled = useMemo(() => scaleIngredients(formula, target), [formula, target]);
  const scaleFactor = guidedScaleFactor(variation.formula, formula.measureMode, formula.servings ?? 4, target);
  const steps = useMemo(() => variation.steps.filter((block) => !block.locked), [variation.steps]);
  const safeStepIndex = steps.length > 0 ? Math.min(stepIndex, steps.length - 1) : 0;
  const progressKey = `${recipe.slug}/${variation.slug}`;
  const ingredientProgress = useIngredientProgress(progressKey, scaled.length);
  const stepProgress = useStepProgress(progressKey, steps.length);
  const step = steps[safeStepIndex];
  const nextStep = steps[safeStepIndex + 1];

  const cumulativeWaterG = useMemo(() => {
    if (guidedMode !== "brew") return undefined;
    let total = 0;
    let anyPour = false;
    for (let i = 0; i <= safeStepIndex; i += 1) {
      const candidate = steps[i];
      if (!candidate) continue;
      const added = scaledWaterAdd(candidate, scaleFactor);
      if (added !== undefined) {
        total += added;
        anyPour = true;
      }
    }
    return anyPour ? Math.round(total * 10) / 10 : undefined;
  }, [guidedMode, safeStepIndex, scaleFactor, steps]);

  const totalBrewWaterG = useMemo(() => {
    if (guidedMode !== "brew") return undefined;
    return computeTotalBrewWaterG(steps, scaleFactor);
  }, [guidedMode, scaleFactor, steps]);

  const [timers, setTimers] = useState<CookTimer[]>([]);
  const running = timers.some((timer) => timer.running);
  const visibleTimers = timers;

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setTimers((current) => {
        let next = current;
        for (const timer of current) {
          if (timer.running && !isComplete(timer)) {
            next = reduceTimers(next, { type: "tick", id: timer.id, at: Date.now() });
          }
        }
        return next;
      });
    }, 500);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    const completed = timers.filter(isComplete).length;
    if (completed > prevComplete.current) {
      try {
        (navigator as Navigator & { vibrate?: (pattern: number[]) => boolean }).vibrate?.([160, 70, 160]);
      } catch {
        // Vibration is optional and may be unavailable or denied by the browser.
      }
      try {
        const AudioContextType =
          window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioContextType) {
          const context = new AudioContextType();
          const oscillator = context.createOscillator();
          const gain = context.createGain();
          oscillator.connect(gain);
          gain.connect(context.destination);
          oscillator.frequency.value = 880;
          gain.gain.value = 0.04;
          oscillator.onended = () => void context.close();
          oscillator.start();
          oscillator.stop(context.currentTime + 0.2);
        }
      } catch {
        // The visible and screen-reader announcement remains the primary alert.
      }
      toast({ title: isFa ? "زمان‌سنج تمام شد" : "Timer complete" });
      if (titleBeforeAlert.current === null) titleBeforeAlert.current = document.title;
      document.title = isFa ? "⏰ زمان‌سنج BYTE" : "⏰ BYTE timer";
      if (titleTimeout.current !== null) window.clearTimeout(titleTimeout.current);
      titleTimeout.current = window.setTimeout(() => {
        if (titleBeforeAlert.current !== null) document.title = titleBeforeAlert.current;
        titleBeforeAlert.current = null;
        titleTimeout.current = null;
      }, 3000);
    }
    prevComplete.current = completed;
  }, [isFa, recipe.title_en, recipe.title_fa, timers, toast]);

  useEffect(() => () => {
    if (titleTimeout.current !== null) window.clearTimeout(titleTimeout.current);
    if (titleBeforeAlert.current !== null) document.title = titleBeforeAlert.current;
    void releaseWakeLock(wakeRef.current);
  }, []);

  const acquire = useCallback(async () => {
    if (!wakeLockSupported(navigator)) return;
    wakeRef.current = await acquireWakeLock(navigator);
    setWake(!!wakeRef.current);
  }, []);

  useEffect(() => {
    if (phase !== "cook") return;
    void acquire();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      void releaseWakeLock(wakeRef.current);
      wakeRef.current = null;
      setWake(false);
    };
  }, [phase, acquire]);

  const goNext = useCallback(() => {
    if (!steps.length) return;
    stepProgress.set(safeStepIndex, true);
    if (safeStepIndex >= steps.length - 1) setPhase("done");
    else setStepIndex((index) => Math.min(steps.length - 1, index + 1));
  }, [safeStepIndex, stepProgress.set, steps.length]);

  useEffect(() => {
    if (phase !== "cook") return;
    const onKey = (event: KeyboardEvent) => {
      const targetElement = event.target as HTMLElement | null;
      const isEditing =
        targetElement?.isContentEditable ||
        !!targetElement?.closest?.("input, textarea, select, button, a, [role='button'], [contenteditable='true']");

      if (event.key === "Escape") {
        event.preventDefault();
        setExitOpen(true);
        return;
      }
      if (isEditing) return;

      const intent = stepKeyIntent(event.key, dir);
      if (!intent) return;
      event.preventDefault();
      if (intent === "next") goNext();
      else setStepIndex((index) => Math.max(0, index - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dir, goNext, phase]);

  const checked = useMemo(
    () => new Set(ingredientProgress.state.slice(0, scaled.length).flatMap((value, index) => value ? [index] : [])),
    [ingredientProgress.state, scaled.length],
  );

  const exit = () => {
    setExitOpen(false);
    router.push(variationHref(recipe.slug, variation.slug));
  };

  const toggleStepTimer = (index: number, durationSeconds: number) => {
    const id = "step-" + index;
    setTimers((current) => {
      const timer = current.find((item) => item.id === id);
      if (!timer) {
        const fresh = createTimer(id, (isFa ? "مرحلهٔ " : "Step ") + numberText(index + 1, isFa), durationSeconds);
        return reduceTimers([...current, fresh], { type: "start", id });
      }
      if (isComplete(timer)) {
        return reduceTimers(reduceTimers(current, { type: "reset", id }), { type: "start", id });
      }
      return reduceTimers(current, { type: timer.running ? "pause" : "start", id });
    });
    setTimerShelfOpen(true);
  };

  const addCustomTimer = (seconds: number, labelFa: string, labelEn: string) => {
    const cleanSeconds = Math.max(5, Math.floor(seconds));
    const id = `custom-${cleanSeconds}-${Date.now()}`;
    const label = isFa ? labelFa : labelEn;
    const fresh = createTimer(id, label, cleanSeconds);
    setTimers((current) => reduceTimers([...current, fresh], { type: "start", id }));
    setTimerShelfOpen(true);
    setQuickTimerMenuOpen(false);
  };

  const timerAction = (id: string, action: "toggle" | "reset" | "restart" | "addMinute" | "remove") => {
    setTimers((current) => {
      if (action === "remove") return reduceTimers(current, { type: "remove", id });
      const timer = current.find((item) => item.id === id);
      if (!timer) return current;
      if (action === "addMinute") return reduceTimers(current, { type: "adjust", id, deltaSeconds: 60 });
      if (action === "reset") return reduceTimers(current, { type: "reset", id });
      if (action === "restart") {
        return reduceTimers(reduceTimers(current, { type: "reset", id }), { type: "start", id });
      }
      if (isComplete(timer)) return reduceTimers(reduceTimers(current, { type: "reset", id }), { type: "start", id });
      return reduceTimers(current, { type: timer.running ? "pause" : "start", id });
    });
  };

  const share = async () => {
    const url = window.location.origin + variationHref(recipe.slug, variation.slug);
    const title = isFa ? recipe.title_fa : recipe.title_en;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast({ title: isFa ? "پیوند نسخه کپی شد" : "Variation link copied" });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      toast({
        title: isFa ? "اشتراک‌گذاری انجام نشد" : "Could not share the link",
        description: isFa ? "دوباره تلاش کنید یا پیوند دستور را کپی کنید." : "Try again or copy the recipe link.",
        variant: "destructive",
      });
    }
  };

  return (
    <main
      data-cook-mode
      dir={dir}
      className="flex h-[100dvh] min-h-[100svh] flex-col overflow-hidden bg-cream text-ink"
      style={{ paddingLeft: "env(safe-area-inset-left)", paddingRight: "env(safe-area-inset-right)" }}
    >
      <header className="z-10 flex shrink-0 items-center justify-between gap-2 border-b-2 border-border bg-[color-mix(in_srgb,var(--vertical-primary)_6%,var(--color-surface))] px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-3 sm:gap-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-base border-2 border-border bg-[var(--vertical-primary)] text-[var(--vertical-text)] shadow-hard-xs sm:size-10">
            <ModeIcon size={20} aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="font-mono text-[9px] font-bold uppercase tracking-[0.18em] text-ink-soft">BYTE / {guidedMode.toUpperCase()}.MODE</p>
            <h1 className="truncate font-display text-base font-bold sm:text-lg">
              {isFa ? recipe.title_fa : recipe.title_en}
            </h1>
            <p className="truncate font-body text-xs text-ink-soft">
              <Link
                href={variationHref(recipe.slug, variation.slug)}
                className="underline-offset-4 hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {isFa ? variation.name_fa : variation.name_en} · {modeName}
              </Link>
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {wake && (
            <span className="hidden items-center gap-1 rounded-base border border-line bg-surface/80 px-2 py-1 font-mono text-[10px] text-ink-soft sm:inline-flex">
              <Sun size={13} aria-hidden />{isFa ? "صفحه روشن" : "Screen on"}
            </span>
          )}
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={isFa ? "Switch language to English" : "تغییر زبان به فارسی"}
            title={isFa ? "English" : "فارسی"}
            className={cn(buttonBase, "h-10 min-h-10 min-w-11 gap-1 bg-surface px-2 text-ink hover:bg-surface-dim sm:h-11 sm:min-h-11 sm:min-w-14 sm:gap-1.5")}
          >
            <Languages size={16} aria-hidden />
            <span dir="ltr" className="text-[10px]">{isFa ? "EN" : "FA"}</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? (isFa ? "رفتن به حالت روشن" : "Switch to light mode") : (isFa ? "رفتن به حالت تاریک" : "Switch to dark mode")}
            title={theme === "dark" ? (isFa ? "حالت روشن" : "Light mode") : (isFa ? "حالت تاریک" : "Dark mode")}
            className={cn(buttonBase, "size-10 min-h-10 bg-surface px-0 text-ink hover:bg-surface-dim sm:size-11 sm:min-h-11")}
          >
            {theme === "dark" ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
          </button>
          <button
            type="button"
            onClick={() => setExitOpen(true)}
            aria-label={isFa ? `خروج از ${modeName}` : `Exit ${guidedModeLabel(guidedMode, false)}`}
            className={cn(buttonBase, "size-10 min-h-10 bg-surface px-0 text-ink hover:bg-surface-dim sm:size-11 sm:min-h-11")}
          >
            <X size={19} aria-hidden />
          </button>
        </div>
      </header>

      <PhaseStrip
        phase={phase}
        isFa={isFa}
        guidedMode={guidedMode}
        canCook={steps.length > 0}
        onSelectPhase={(nextPhase) => {
          if (nextPhase === "cook" && !steps.length) return;
          setPhase(nextPhase);
        }}
      />

      {phase === "prep" && (
        <PrepPanel
          isFa={isFa}
          mode={formula.measureMode}
          hasRows={hasRows}
          target={target}
          setTarget={setTarget}
          scaled={scaled}
          checked={checked}
          onToggle={ingredientProgress.toggle}
          onCheckAll={() => ingredientProgress.setAll(true)}
          displayUnit={displayUnit}
          onDisplayUnitChange={setDisplayUnit}
          recipe={recipe}
          variation={variation}
          guidedMode={guidedMode}
          availableModes={availableModes}
          onModeChange={(nextMode) => router.push(guidedModeHref(recipe.slug, variation.slug, nextMode))}
          scaleFactor={scaleFactor}
          onStart={() => {
            if (steps.length) {
              setStepIndex(0);
              setPhase("cook");
            }
          }}
          stepsAvailable={steps.length > 0}
        />
      )}

      {phase === "cook" && step && (
        <CookStep
          recipe={recipe}
          variation={variation}
          step={step}
          nextStep={nextStep}
          guidedMode={guidedMode}
          scaleFactor={scaleFactor}
          cumulativeWaterG={cumulativeWaterG}
          totalBrewWaterG={totalBrewWaterG}
          index={safeStepIndex}
          total={steps.length}
          stepDoneState={stepProgress.state}
          onSelectStep={(idx) => setStepIndex(idx)}
          onCompleteAll={() => {
            stepProgress.setAll(true);
            setPhase("done");
          }}
          isFa={isFa}
          mode={formula.measureMode}
          scaled={scaled}
          checked={checked}
          onToggleIngredient={ingredientProgress.toggle}
          displayUnit={displayUnit}
          onDisplayUnitChange={setDisplayUnit}
          mobileIngredientsOpen={mobileIngredientsOpen}
          onToggleMobileIngredients={() => setMobileIngredientsOpen((open) => !open)}
          desktopIngredientsOpen={desktopIngredientsOpen}
          onToggleDesktopIngredients={() => setDesktopIngredientsOpen((open) => !open)}
          quickTimerMenuOpen={quickTimerMenuOpen}
          onToggleQuickTimerMenu={() => setQuickTimerMenuOpen((open) => !open)}
          onAddQuickTimer={addCustomTimer}
          timer={timers.find((item) => item.id === "step-" + safeStepIndex)}
          onTimer={(duration) => toggleStepTimer(safeStepIndex, duration)}
        />
      )}

      {phase === "cook" && !step && (
        <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          <p className="font-display text-xl font-bold">{isFa ? "مرحله‌ای برای نمایش نیست" : "No cooking steps available"}</p>
          <p className="max-w-prose font-body text-sm text-ink-soft">
            {isFa ? `برای ${modeName} هنوز مرحله‌ای ثبت نشده است. می‌توانید به نسخهٔ دستور برگردید.` : `No steps are available for ${guidedModeLabel(guidedMode, false)} yet. Return to the variation for now.`}
          </p>
          <Link className={cn(buttonBase, "bg-ink text-cream")} href={variationHref(recipe.slug, variation.slug)}>
            {isFa ? "بازگشت به دستور" : "Back to variation"}
          </Link>
        </section>
      )}

      {phase === "done" && (
        <section className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-4 py-8 pb-[calc(env(safe-area-inset-bottom)+2rem)]">
          <div className="surface-raised flex w-full max-w-lg flex-col items-center gap-4 bg-surface p-6 text-center sm:p-8">
            <CookPixelStage sceneId="serve" isFa={isFa} variant="compact" className="max-w-xs" />
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">BYTE / DONE</p>
            <h2 className="font-display text-3xl font-bold sm:text-4xl">
              {guidedMode === "cook"
                ? (isFa ? "نوش جان!" : "Enjoy your meal!")
                : guidedModeDoneHeadline(guidedMode, isFa)}
            </h2>
            <p className="font-body text-lg font-bold text-ink">{isFa ? recipe.title_fa : recipe.title_en}</p>
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-ink-soft">
              <span>{isFa ? variation.name_fa : variation.name_en}</span>
              {steps.length > 0 && (
                <>
                  <span aria-hidden>·</span>
                  <span>
                    {isFa
                      ? `${numberText(steps.length, true)} مرحله تکمیل شد`
                      : `${steps.length} steps completed`}
                  </span>
                </>
              )}
            </div>
            {variation.author && (
              <p className="font-mono text-xs text-ink-soft">
                {isFa ? "اثر" : "By"} {variation.author.username ? (
                  <Link href={memberProfileHref(variation.author.username)} dir="ltr" className="font-bold text-brand-deep underline underline-offset-4">@{variation.author.username}</Link>
                ) : variation.author.name}
              </p>
            )}
            <CookDoneExtras
              recipe={recipe}
              variation={variation}
              isFa={isFa}
              buttonBase={buttonBase}
              onReset={() => {
                setStepIndex(0);
                setPhase("cook");
              }}
              onShare={share}
            />
          </div>
        </section>
      )}

      <TimerDock
        timers={visibleTimers}
        open={timerShelfOpen}
        isFa={isFa}
        onToggle={() => setTimerShelfOpen((open) => !open)}
        onAction={timerAction}
      />

      {phase === "cook" && step && (
        <StepNavigation
          index={safeStepIndex}
          total={steps.length}
          isFa={isFa}
          guidedMode={guidedMode}
          onPrevious={() => setStepIndex((index) => Math.max(0, index - 1))}
          onNext={goNext}
        />
      )}

      <AlertDialog open={exitOpen} onOpenChange={setExitOpen}>
        <AlertDialogContent className="surface-raised max-w-sm" dir={dir}>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-lg font-bold">
              {isFa ? `از ${modeName} خارج می‌شوید؟` : `Leave ${guidedModeLabel(guidedMode, false)}?`}
            </AlertDialogTitle>
            <AlertDialogDescription className="font-body text-sm text-ink-soft">
              {isFa ? "زمان‌سنج‌ها با خروج متوقف می‌شوند." : "Timers stop when you leave."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-border bg-surface font-mono text-xs uppercase">
              {isFa ? `ادامهٔ ${modeName}` : `Keep ${guidedModeLabel(guidedMode, false)}`}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                exit();
              }}
              className="border-2 border-border bg-brand-deep font-mono text-xs uppercase text-surface hover:bg-brand-deep/90"
            >
              {isFa ? "خروج" : "Exit"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}

function PhaseStrip({
  phase,
  isFa,
  guidedMode,
  canCook,
  onSelectPhase,
}: {
  phase: Phase;
  isFa: boolean;
  guidedMode: GuidedMode;
  canCook: boolean;
  onSelectPhase: (phase: "prep" | "cook") => void;
}) {
  const phases: { key: Phase; fa: string; en: string }[] = [
    { key: "prep", fa: "آماده‌سازی", en: "Prep" },
    { key: "cook", fa: guidedMode === "cook" ? "آشپزی" : guidedMode === "bake" ? "پخت" : guidedMode === "brew" ? "دم‌آوری" : "ترکیب", en: guidedMode === "cook" ? "Cook" : guidedMode === "bake" ? "Bake" : guidedMode === "brew" ? "Brew" : "Mix" },
    { key: "done", fa: "پایان", en: "Done" },
  ];
  const currentIndex = phases.findIndex((item) => item.key === phase);
  return (
    <nav aria-label={isFa ? `پیشرفت ${guidedModeLabel(guidedMode, true)}` : `${guidedModeLabel(guidedMode, false)} progress`} className="shrink-0 border-b border-line bg-surface px-4 py-2 sm:px-6">
      <ol className="mx-auto flex max-w-6xl items-center gap-2">
        {phases.map((item, index) => {
          const active = index === currentIndex;
          const complete = index < currentIndex;
          const clickable = item.key === "prep" || (item.key === "cook" && canCook);
          const inner = (
            <>
              <span className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-base border font-mono text-[10px] font-bold transition-colors",
                active ? "border-border bg-[var(--vertical-primary)] text-[var(--vertical-text)]" :
                  complete ? "border-border bg-ink text-cream" : "border-line bg-cream text-ink-soft",
              )}>
                {complete ? <Check size={13} aria-hidden /> : numberText(index + 1, isFa)}
              </span>
              <span className={cn("truncate font-body text-xs sm:text-xs", active ? "font-bold text-ink" : "font-medium text-ink-soft")}>
                {isFa ? item.fa : item.en}
              </span>
            </>
          );
          return (
            <li key={item.key} aria-current={active ? "step" : undefined} className="flex min-w-0 flex-1 items-center gap-2">
              {clickable ? (
                <button
                  type="button"
                  onClick={() => onSelectPhase(item.key as "prep" | "cook")}
                  className="flex min-h-9 min-w-0 items-center gap-2 rounded-base border-0 bg-transparent p-0 text-start shadow-none hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {inner}
                </button>
              ) : (
                <div className="flex min-h-9 min-w-0 items-center gap-2">
                  {inner}
                </div>
              )}
              {index < phases.length - 1 && <span aria-hidden className="h-px flex-1 bg-line" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function Stepper({
  label,
  value,
  onChange,
  isFa,
  min = 1,
  max = 99,
  step = 1,
  display,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  isFa: boolean;
  min?: number;
  max?: number;
  step?: number;
  display?: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label={(isFa ? "کم‌کردن " : "Decrease ") + label}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - step))}
        className={cn(buttonBase, "size-12 min-h-12 bg-surface px-0 hover:bg-surface-dim")}
      >
        <Minus size={18} aria-hidden />
      </button>
      <span dir="ltr" aria-live="polite" className="min-w-[4ch] text-center font-mono text-xl font-bold">
        {numberText(display ?? value, isFa)}
      </span>
      <button
        type="button"
        aria-label={(isFa ? "زیادکردن " : "Increase ") + label}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + step))}
        className={cn(buttonBase, "size-12 min-h-12 bg-surface px-0 hover:bg-surface-dim")}
      >
        <Plus size={18} aria-hidden />
      </button>
    </div>
  );
}

function ScaledIngredientRow({
  row,
  index,
  checked,
  highlighted = false,
  displayUnit,
  isFa,
  onToggle,
  compact = false,
}: {
  row: ScaledRow;
  index: number;
  checked: boolean;
  highlighted?: boolean;
  displayUnit: MeasureDisplayUnit;
  isFa: boolean;
  onToggle: (index: number) => void;
  compact?: boolean;
}) {
  const { getIngredient } = useContent();
  const ingredient = getIngredient(row.ingredient);
  const name = ingredient ? (isFa ? ingredient.name_fa : ingredient.name_en) : row.ingredient;
  const { amount, shownUnit, approximate } = formatScaledIngredient(row, ingredient, displayUnit, isFa);
  const iconId = resolveIngredientPixel({
    id: row.ingredient,
    name_fa: ingredient?.name_fa,
    name_en: ingredient?.name_en,
    type: ingredient?.type,
  });

  return (
    <li>
      <button
        type="button"
        onClick={() => onToggle(index)}
        aria-pressed={checked}
        className={cn(
          "group flex w-full max-w-full overflow-hidden cursor-pointer items-center gap-2 rounded-base border-2 px-2.5 text-start transition-all duration-[var(--dur-key)] sm:gap-3 sm:px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2",
          compact ? "min-h-11 py-2" : "min-h-14 py-2.5",
          checked
            ? "translate-x-[var(--byte-press-sm-x)] translate-y-[var(--byte-press-sm-y)] border-border/55 bg-surface-dim/85 text-ink-soft shadow-none hover:bg-surface-dim"
            : highlighted
              ? "border-[var(--vertical-primary)] bg-[color-mix(in_srgb,var(--vertical-primary)_8%,var(--color-surface))] text-ink shadow-hard-sm hover:bg-cream"
              : "border-border bg-surface text-ink shadow-hard-sm hover:bg-cream active:translate-x-[var(--byte-press-sm-x)] active:translate-y-[var(--byte-press-sm-y)] active:shadow-none",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "flex shrink-0 items-center justify-center rounded-base border-2 border-border transition-colors duration-[var(--dur-key)]",
            compact ? "size-6" : "size-7",
            checked
              ? "checklist-box-pop bg-mustard text-ink-on-accent shadow-none"
              : "bg-cream text-ink shadow-hard-xs group-hover:bg-mustard/25",
          )}
        >
          <Check size={compact ? 14 : 16} strokeWidth={3} className={cn("transition-transform duration-[var(--dur-key)] ease-out", checked ? "scale-100 opacity-100" : "scale-50 opacity-0")} aria-hidden />
        </span>
        <span
          aria-hidden
          className={cn(
            "flex shrink-0 items-center justify-center rounded-[4px] border border-border/50 bg-cream",
            compact ? "size-7" : "size-8",
            checked && "opacity-55",
          )}
        >
          <IngredientPixelIcon iconId={iconId} className={cn("cook-ing-icon", compact ? "size-5" : "size-6")} />
        </span>
        <span dir="auto" className={cn("min-w-0 flex-1 break-words [overflow-wrap:anywhere] font-body", compact ? "text-sm" : "text-base", checked && "text-ink-soft line-through decoration-2 decoration-ink-soft/75")}>
          {name}
          {highlighted && !checked && (
            <span className="ms-1.5 inline-block rounded-[3px] border border-[var(--vertical-primary)] bg-[var(--vertical-muted)] px-1.5 py-0.5 align-middle font-body text-[10px] font-bold text-ink">
              {isFa ? "این مرحله" : "Now"}
            </span>
          )}
        </span>
        <span dir="ltr" className={cn("max-w-[44%] shrink-0 break-words text-end font-mono font-bold text-ink-soft", compact ? "text-xs" : "text-sm")}>
          {approximate && <span aria-label={isFa ? "تقریبی" : "approximate"}>≈ </span>}
          {amount} {shownUnit}
        </span>
      </button>
    </li>
  );
}

export function PrepPanel({
  isFa,
  mode,
  hasRows,
  target,
  setTarget,
  scaled,
  checked,
  onToggle,
  onCheckAll = () => {},
  displayUnit: controlledUnit,
  onDisplayUnitChange,
  onStart,
  recipe,
  variation,
  guidedMode = "cook",
  availableModes = ["cook"],
  onModeChange,
  scaleFactor = 1,
  stepsAvailable = true,
}: {
  isFa: boolean;
  mode: CookFormula["measureMode"];
  hasRows: boolean;
  target: ScaleTarget;
  setTarget: (update: (target: ScaleTarget) => ScaleTarget) => void;
  scaled: ReturnType<typeof scaleIngredients>;
  checked: Set<number>;
  onToggle: (index: number) => void;
  onCheckAll?: () => void;
  displayUnit?: MeasureDisplayUnit;
  onDisplayUnitChange?: (unit: MeasureDisplayUnit) => void;
  onStart: () => void;
  recipe?: RecipeFamily;
  variation?: Variation;
  guidedMode?: GuidedMode;
  availableModes?: GuidedMode[];
  onModeChange?: (mode: GuidedMode) => void;
  scaleFactor?: number;
  stepsAvailable?: boolean;
}) {
  const [localDisplayUnit, setLocalDisplayUnit] = useState<MeasureDisplayUnit>("mass");
  const displayUnit = controlledUnit ?? localDisplayUnit;
  const setDisplayUnit = onDisplayUnitChange ?? setLocalDisplayUnit;
  const countLabel = isFa ? "مواد" : "ingredients";
  const hasDurations = Boolean(recipe && (recipe.prep_min > 0 || recipe.cook_min > 0 || (recipe.rest_min ?? 0) > 0));

  return (
    <>
      <section className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto grid w-full max-w-6xl gap-5 p-4 sm:gap-6 sm:p-6 lg:grid-cols-[minmax(16rem,0.8fr)_minmax(0,1.2fr)] lg:gap-8 lg:p-8">
          <section className="surface-raised h-fit space-y-5 bg-surface p-4 sm:p-5">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-ink-soft">
                {isFa ? "۰۱ / آماده‌سازی" : "01 / PREP"}
              </p>
              <h2 className="mt-1 font-display text-xl font-bold">{isFa ? "مقدارها را تنظیم کنید" : "Set your amounts"}</h2>
              {hasDurations && recipe && (
                <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-medium text-ink-soft">
                  {recipe.prep_min > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-base border border-line bg-cream px-2 py-0.5">
                      <Clock size={12} aria-hidden />
                      {isFa ? "آماده‌سازی:" : "Prep:"} {formatRecipeDuration(recipe.prep_min, isFa)}
                    </span>
                  )}
                  {recipe.cook_min > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-base border border-line bg-cream px-2 py-0.5">
                      {guidedMode === "bake"
                        ? (isFa ? "پخت در فر:" : "Bake:")
                        : guidedMode === "brew"
                          ? (isFa ? "دم‌آوری:" : "Brew:")
                          : guidedMode === "mix"
                            ? (isFa ? "ترکیب:" : "Mix:")
                            : (isFa ? "پخت:" : "Cook:")}{" "}
                      {formatRecipeDuration(recipe.cook_min, isFa)}
                    </span>
                  )}
                  {(recipe.rest_min ?? 0) > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-base border border-line bg-cream px-2 py-0.5">
                      {isFa ? "استراحت:" : "Rest:"} {formatRecipeDuration(recipe.rest_min ?? 0, isFa)}
                    </span>
                  )}
                </div>
              )}
            </div>

            {recipe && variation && recipe.variations.length > 1 && (
              <div className="space-y-2">
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                  {isFa ? "نسخه‌ها" : "VARIATIONS"}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {recipe.variations.map((sibling) => {
                    const active = sibling.slug === variation.slug;
                    return (
                      <Link
                        key={sibling.id || sibling.slug}
                        href={guidedModeHref(recipe.slug, sibling.slug, guidedMode)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "inline-flex min-h-9 items-center rounded-base border px-2.5 py-1 font-body text-xs font-semibold transition-colors",
                          active
                            ? "border-border bg-mustard text-ink-on-accent shadow-hard-xs"
                            : "border-line bg-cream text-ink hover:border-border hover:bg-surface-dim",
                        )}
                      >
                        {isFa ? sibling.name_fa : sibling.name_en}
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}

            {availableModes.length > 1 && (
              <div className="space-y-2">
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                  {isFa ? "راهنمای مناسب" : "GUIDE MODE"}
                </p>
                <div role="group" aria-label={isFa ? "انتخاب حالت راهنمای پخت" : "Choose a preparation guide"} className="grid grid-cols-2 gap-2">
                  {availableModes.map((availableMode) => (
                    <button
                      key={availableMode}
                      type="button"
                      aria-pressed={availableMode === guidedMode}
                      onClick={() => onModeChange?.(availableMode)}
                      className={cn(buttonBase, "min-h-10 px-2 text-[10px]", availableMode === guidedMode ? "bg-[var(--vertical-primary)] text-[var(--vertical-text)]" : "bg-surface text-ink hover:bg-surface-dim")}
                    >
                      {guidedModeLabel(availableMode, isFa)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!hasRows ? (
              <p className="border-s-4 border-[var(--vertical-primary)] bg-surface-dim p-3 font-body text-sm text-ink-soft">
                {isFa ? "این نسخه مقدار عددی ندارد؛ مواد فقط برای چک‌کردن نمایش داده می‌شوند." : "This variation has no numeric formula; ingredients are shown as a checklist."}
              </p>
            ) : mode === "bakers" ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <div className="space-y-2">
                  <p className="font-body text-sm font-semibold">{isFa ? "تعداد" : "Pieces"}</p>
                  <Stepper label={isFa ? "تعداد" : "pieces"} value={target.pieces ?? 1} onChange={(value) => setTarget((current) => ({ ...current, pieces: value }))} isFa={isFa} max={40} />
                </div>
                <div className="space-y-2">
                  <p className="font-body text-sm font-semibold">{isFa ? "وزن هر عدد · گرم" : "Weight per piece · g"}</p>
                  <Stepper label={isFa ? "وزن" : "weight"} value={target.weightPerPieceG ?? 500} onChange={(value) => setTarget((current) => ({ ...current, weightPerPieceG: value }))} isFa={isFa} min={50} max={2000} step={25} display={String(target.weightPerPieceG ?? 500)} />
                </div>
              </div>
            ) : mode === "ratio" ? (
              <div className="space-y-2">
                <p className="font-body text-sm font-semibold">{isFa ? "پیمانه" : "Cups"}</p>
                <Stepper label={isFa ? "پیمانه" : "cups"} value={target.cups ?? 1} onChange={(value) => setTarget((current) => ({ ...current, cups: value }))} isFa={isFa} max={12} />
              </div>
            ) : (
              <div className="space-y-2">
                <p className="font-body text-sm font-semibold">{isFa ? "برای چند نفر؟" : "Servings"}</p>
                <Stepper label={isFa ? "وعده" : "servings"} value={target.servings ?? 4} onChange={(value) => setTarget((current) => ({ ...current, servings: value }))} isFa={isFa} max={12} />
              </div>
            )}
            {recipe && variation && <GuidedModeDetails recipe={recipe} variation={variation} guidedMode={guidedMode} isFa={isFa} scaleFactor={scaleFactor} />}
          </section>

          <section className="min-w-0">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-ink-soft">
                  {isFa ? "۰۲ / مواد اولیه" : "02 / INGREDIENTS"}
                </p>
                <h2 className="mt-1 font-display text-xl font-bold">{isFa ? "مواد را آماده کنید" : "Gather your ingredients"}</h2>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <span className="shrink-0 rounded-base border border-line bg-surface px-2.5 py-1 font-mono text-xs text-ink-soft">
                  {numberText(checked.size, isFa)} / {numberText(scaled.length, isFa)} {countLabel}
                </span>
                <button
                  type="button"
                  onClick={onCheckAll}
                  disabled={scaled.length === 0 || checked.size >= scaled.length}
                  aria-pressed={scaled.length > 0 && checked.size >= scaled.length}
                  className={cn(buttonBase, "min-h-10 px-2.5 text-[10px]", checked.size >= scaled.length && scaled.length > 0 ? "bg-[var(--vertical-primary)] text-[var(--vertical-text)]" : "bg-surface text-ink hover:bg-surface-dim")}
                >
                  <CheckCheck size={16} aria-hidden />
                  {isFa ? "همهٔ مواد را دارم" : "I have all ingredients"}
                </button>
              </div>
            </div>

            {mode !== "ratio" && hasRows && (
              <div className="mb-3">
                <MeasureUnitPicker value={displayUnit} onChange={setDisplayUnit} isFa={isFa} />
              </div>
            )}

            <ul className="space-y-2">
              {scaled.length === 0 ? (
                <li className="rounded-base border-2 border-dashed border-line bg-surface p-5 text-center font-body text-sm text-ink-soft">
                  {isFa ? "ماده‌ای برای نمایش ثبت نشده است." : "No ingredients are available for this variation."}
                </li>
              ) : (
                scaled.map((row, index) => (
                  <ScaledIngredientRow
                    key={row.ingredient + "-" + index}
                    row={row}
                    index={index}
                    checked={checked.has(index)}
                    displayUnit={displayUnit}
                    isFa={isFa}
                    onToggle={onToggle}
                  />
                ))
              )}
            </ul>
          </section>
        </div>
      </section>

      <footer className="shrink-0 border-t-2 border-border bg-surface px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {!stepsAvailable ? (
            <p className="font-body text-xs text-ink-soft">
              {isFa ? "برای این راهنما هنوز مرحله‌ای ثبت نشده است." : "This guide has no steps yet."}
            </p>
          ) : scaled.length > 0 ? (
            <p className="font-body text-xs text-ink-soft">
              {isFa
                ? `${numberText(checked.size, true)} از ${numberText(scaled.length, true)} ماده آماده شد`
                : `${checked.size} of ${scaled.length} ingredients ready`}
            </p>
          ) : null}
          <button
            type="button"
            onClick={onStart}
            disabled={!stepsAvailable}
            className={cn(buttonBase, "min-h-14 w-full bg-brand-deep px-6 text-sm text-surface hover:bg-brand-deep/90 disabled:shadow-none sm:ms-auto sm:w-auto sm:min-w-56")}
          >
            <Play size={18} aria-hidden /> {guidedModeStartLabel(guidedMode, isFa)}
          </button>
        </div>
      </footer>
    </>
  );
}

function GuidedModeDetails({
  recipe,
  variation,
  guidedMode,
  isFa,
  scaleFactor,
}: {
  recipe: RecipeFamily;
  variation: Variation;
  guidedMode: GuidedMode;
  isFa: boolean;
  scaleFactor: number;
}) {
  const { getIngredient } = useContent();
  const details: Array<[string, string]> = [];
  let title = "";
  if (guidedMode === "bake") {
    title = isFa ? "پروفایل پخت" : "BAKE PROFILE";
    const profile = variation.baking_profile;
    if (typeof profile?.tempC === "number") details.push([isFa ? "دمای فر" : "Oven", `${numberText(profile.tempC, isFa)}°C`]);
    if (typeof profile?.timeMin === "number") details.push([isFa ? "زمان پخت" : "Bake time", formatRecipeDuration(profile.timeMin, isFa)]);
    if (profile?.note) details.push([isFa ? "یادداشت فر" : "Oven note", profile.note]);
    if (variation.fermentation.time_h > 0) details.push([isFa ? "تخمیر" : "Fermentation", `${numberText(variation.fermentation.time_h, isFa)}h · ${numberText(variation.fermentation.temp_c, isFa)}°C`]);
  } else if (guidedMode === "brew") {
    title = isFa ? "پارامترهای دم‌آوری" : "BREW PARAMETERS";
    const brew = recipe.brew_params;
    const ratio = variation.ratio_label || brew?.ratio_label;
    if (ratio) details.push([isFa ? "نسبت" : "Ratio", ratio]);
    if (typeof brew?.temp_c === "number") details.push([isFa ? "دمای آب" : "Water temperature", `${numberText(brew.temp_c, isFa)}°C`]);
    if (typeof brew?.time_min === "number") details.push([isFa ? "زمان کل" : "Total time", formatRecipeDuration(brew.time_min, isFa)]);
    const grind = isFa ? brew?.grind_fa || brew?.grind_en : brew?.grind_en || brew?.grind_fa;
    if (grind) details.push([isFa ? "آسیاب" : "Grind", grind]);
    const water = variation.steps.reduce((sum, step) => sum + (scaledWaterAdd(step, scaleFactor) ?? 0), 0);
    if (water > 0) details.push([isFa ? "آب مرحله‌ای" : "Poured water", `${numberText(formatAmount(water), isFa)} g`]);
  } else if (guidedMode === "mix") {
    title = isFa ? "روش سرو" : "SERVING DETAILS";
    const serve = recipe.serve_params;
    const glass = isFa ? serve?.glass_fa || serve?.glass_en : serve?.glass_en || serve?.glass_fa;
    const note = isFa ? serve?.note_fa || serve?.note_en : serve?.note_en || serve?.note_fa;
    if (glass) details.push([isFa ? "لیوان" : "Glass", glass]);
    if (serve?.ice) details.push([isFa ? "یخ" : "Ice", isFa ? "دارد" : "Included"]);
    if (serve?.serve_temp) {
      const temp = { hot: isFa ? "گرم" : "Hot", cold: isFa ? "سرد" : "Cold", iced: isFa ? "با یخ" : "Iced" }[serve.serve_temp];
      details.push([isFa ? "دمای سرو" : "Serve temperature", temp]);
    }
    if (note) details.push([isFa ? "یادداشت" : "Note", note]);
  }

  if (guidedMode === "cook") return null;
  const bakePercentages = guidedMode === "bake" && variation.measure_mode === "bakers"
    ? variation.formula.items.filter((item) => Number.isFinite(item.bakers_pct) && item.bakers_pct > 0)
    : [];
  if (guidedMode === "bake" && bakePercentages.length) {
    details.push([isFa ? "فرمول" : "Formula", bakePercentages.map((item) => {
      const ingredient = getIngredient(item.ingredient);
      const name = ingredient ? (isFa ? ingredient.name_fa : ingredient.name_en) : item.ingredient;
      return `${name} ${numberText(formatAmount(item.bakers_pct), isFa)}%`;
    }).join(" · ")]);
  }
  const missingMessage = guidedMode === "bake"
    ? (isFa ? "دمای فر یا زمان پخت برای این نسخه کامل ثبت نشده؛ مقدارها را حدس نمی‌زنیم." : "Oven temperature or bake time is incomplete for this variation, so values are not guessed.")
    : guidedMode === "brew"
      ? (isFa ? "بعضی پارامترهای دم‌آوری ثبت نشده‌اند؛ فقط مقادیر موجود نمایش داده می‌شوند." : "Some brew parameters are missing; only recorded values are shown.")
      : (isFa ? "اطلاعات سرو کامل نیست؛ فقط داده‌های ثبت‌شده نمایش داده می‌شوند." : "Serving details are incomplete; only recorded values are shown.");

  return (
    <section className="space-y-3 border-t border-line pt-4" aria-label={title}>
      <h3 className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">{title}</h3>
      {details.length ? (
        <dl className="space-y-2">
          {details.map(([label, value]) => (
            <div key={label} className="flex items-start justify-between gap-3 border-b border-line/70 pb-2 text-sm last:border-0">
              <dt className="shrink-0 font-body text-ink-soft">{label}</dt>
              <dd dir="auto" className="text-end font-body font-semibold text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {details.length === 0 && (
        <p className="border-s-4 border-[var(--vertical-primary)] bg-surface-dim p-3 font-body text-xs leading-relaxed text-ink-soft">{missingMessage}</p>
      )}
      {guidedMode === "brew" && !variation.steps.some((step) => typeof step.water_add_g === "number") && (
        <p className="font-body text-xs text-ink-soft">{isFa ? "مقدار آب هر ریزش برای این دستور ثبت نشده است." : "Water amounts for individual pours are not recorded."}</p>
      )}
    </section>
  );
}

function IngredientsReferenceList({
  isFa,
  mode,
  scaled,
  checked,
  activeIngredientIndices,
  displayUnit,
  onDisplayUnitChange,
  onToggle,
}: {
  isFa: boolean;
  mode: CookFormula["measureMode"];
  scaled: ScaledRow[];
  checked: Set<number>;
  activeIngredientIndices?: ReadonlySet<number>;
  displayUnit: MeasureDisplayUnit;
  onDisplayUnitChange: (unit: MeasureDisplayUnit) => void;
  onToggle: (index: number) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-sm font-bold text-ink">
          {isFa ? "مواد لازمِ مقیاس‌شده" : "Scaled ingredients"}
        </h3>
        <span className="rounded-base border border-line bg-cream px-2 py-0.5 font-mono text-[11px] text-ink-soft">
          {numberText(checked.size, isFa)}/{numberText(scaled.length, isFa)}
        </span>
      </div>
      {mode !== "ratio" && (
        <MeasureUnitPicker value={displayUnit} onChange={onDisplayUnitChange} isFa={isFa} />
      )}
      <ul className="space-y-1.5">
        {scaled.map((row, index) => (
          <ScaledIngredientRow
            key={`ref-${row.ingredient}-${index}`}
            row={row}
            index={index}
            checked={checked.has(index)}
            highlighted={activeIngredientIndices?.has(index) ?? false}
            displayUnit={displayUnit}
            isFa={isFa}
            onToggle={onToggle}
            compact
          />
        ))}
      </ul>
    </div>
  );
}

function CookStep({
  recipe,
  variation,
  step,
  nextStep,
  guidedMode,
  index,
  total,
  stepDoneState,
  onSelectStep,
  onCompleteAll,
  isFa,
  mode,
  scaled,
  checked,
  onToggleIngredient,
  displayUnit,
  onDisplayUnitChange,
  mobileIngredientsOpen,
  onToggleMobileIngredients,
  desktopIngredientsOpen,
  onToggleDesktopIngredients,
  quickTimerMenuOpen,
  onToggleQuickTimerMenu,
  onAddQuickTimer,
  scaleFactor,
  cumulativeWaterG,
  totalBrewWaterG,
  timer,
  onTimer,
}: {
  recipe: RecipeFamily;
  variation: Variation;
  step: Variation["steps"][number];
  nextStep?: Variation["steps"][number];
  guidedMode: GuidedMode;
  index: number;
  total: number;
  stepDoneState: boolean[];
  onSelectStep: (index: number) => void;
  onCompleteAll: () => void;
  isFa: boolean;
  mode: CookFormula["measureMode"];
  scaled: ScaledRow[];
  checked: Set<number>;
  onToggleIngredient: (index: number) => void;
  displayUnit: MeasureDisplayUnit;
  onDisplayUnitChange: (unit: MeasureDisplayUnit) => void;
  mobileIngredientsOpen: boolean;
  onToggleMobileIngredients: () => void;
  desktopIngredientsOpen: boolean;
  onToggleDesktopIngredients: () => void;
  quickTimerMenuOpen: boolean;
  onToggleQuickTimerMenu: () => void;
  onAddQuickTimer: (seconds: number, labelFa: string, labelEn: string) => void;
  scaleFactor: number;
  cumulativeWaterG?: number;
  totalBrewWaterG?: number;
  timer?: CookTimer;
  onTimer: (durationSeconds: number) => void;
}) {
  const { getIngredient } = useContent();
  const text = isFa ? step.text_fa : step.text_en;
  const nextText = nextStep ? (isFa ? nextStep.text_fa : nextStep.text_en) : "";
  const stepLabel = isFa ? "مرحلهٔ " + numberText(index + 1, isFa) : "Step " + numberText(index + 1, isFa);
  const resolvedStage = step.mode_stage ?? inferStepModeStage(step, guidedMode, index, total);
  const stageLabel = modeStageLabel(guidedMode, resolvedStage, isFa);
  const pixelScene = resolveCookPixelScene(step, guidedMode, resolvedStage);
  const stepCues = extractStepCues(step);
  const timing = effectiveStepTiming(step);
  const matchedIndices = useMemo(() => {
    const rows = scaled.map((row, rowIndex) => {
      const ing = getIngredient(row.ingredient);
      return {
        index: rowIndex,
        id: row.ingredient,
        name_fa: ing?.name_fa,
        name_en: ing?.name_en,
        type: ing?.type,
      };
    });
    return matchStepIngredients(step, rows);
  }, [getIngredient, scaled, step]);
  const activeIngredientIndices = useMemo(() => new Set(matchedIndices), [matchedIndices]);
  const stepIngredients: StepIngredientChip[] = useMemo(
    () =>
      matchedIndices.map((rowIndex) => {
        const row = scaled[rowIndex];
        const ing = getIngredient(row.ingredient);
        const name = ing ? (isFa ? ing.name_fa : ing.name_en) : row.ingredient;
        const { amount, shownUnit, approximate } = formatScaledIngredient(row, ing, displayUnit, isFa);
        return {
          index: rowIndex,
          name,
          amountText: `${approximate ? "≈" : ""}${amount} ${shownUnit}`,
          iconId: resolveIngredientPixel({
            id: row.ingredient,
            name_fa: ing?.name_fa,
            name_en: ing?.name_en,
            type: ing?.type,
          }),
          checked: checked.has(rowIndex),
        };
      }),
    [checked, displayUnit, getIngredient, isFa, matchedIndices, scaled],
  );
  const durationSeconds = timing.seconds;
  const waterAdded = guidedMode === "brew" ? scaledWaterAdd(step, scaleFactor) : undefined;
  const quickTimers = guidedModeQuickTimerPresets(guidedMode);
  const timerProgress = timer && timer.duration > 0 ? 1 - timer.remaining / timer.duration : 0;
  const brewStageModel = useMemo(
    () =>
      guidedMode === "brew"
        ? buildBrewStageModel({
            recipe,
            variation,
            step,
            resolvedStage,
            waterAdded,
            cumulativeWaterG,
            totalWaterG: totalBrewWaterG,
            timerRunning: Boolean(timer?.running),
            timerProgress,
          })
        : null,
    [cumulativeWaterG, guidedMode, recipe, resolvedStage, step, timer?.running, timerProgress, totalBrewWaterG, variation, waterAdded],
  );
  const timerLabel = !timer
    ? (isFa ? "شروع زمان‌سنج" : "Start timer")
    : isComplete(timer)
      ? (isFa ? "شروع دوبارهٔ زمان‌سنج" : "Restart timer")
      : timer.running
        ? (isFa ? "مکث زمان‌سنج" : "Pause timer")
        : timer.remaining < timer.duration
          ? (isFa ? "ادامهٔ زمان‌سنج" : "Resume timer")
          : (isFa ? "شروع زمان‌سنج" : "Start timer");

  return (
    <section aria-labelledby="cook-step-title" className="flex min-h-0 flex-1 flex-col">
      {/* Progress bar, step dots & kitchen utilities */}
      <div className="shrink-0 border-b border-line bg-surface px-4 py-2.5 sm:px-6">
        <div className="mx-auto max-w-6xl space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
              <span>{stepLabel}</span>
              {stageLabel && (
                <span className="rounded-base border border-[var(--vertical-primary)] bg-[var(--vertical-primary)]/15 px-2 py-0.5 font-body text-[11px] font-bold text-ink">
                  {stageLabel}
                </span>
              )}
              <span dir="ltr" className="opacity-80">
                ({numberText(index + 1, isFa)} / {numberText(total, isFa)})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {scaled.length > 0 && (
                <>
                  <button
                    type="button"
                    aria-expanded={mobileIngredientsOpen}
                    onClick={onToggleMobileIngredients}
                    className={cn(
                      "inline-flex !min-h-8 h-8 items-center gap-1.5 rounded-base border border-border/70 px-2.5 py-1 font-body text-xs font-semibold !shadow-none transition-colors lg:hidden",
                      mobileIngredientsOpen ? "bg-mustard text-ink-on-accent" : "bg-cream text-ink hover:bg-surface-dim",
                    )}
                  >
                    <ListChecks size={14} aria-hidden />
                    <span>{isFa ? "مواد" : "Ingredients"}</span>
                    <span dir="ltr" className="font-mono text-[10px] opacity-80">
                      {numberText(checked.size, isFa)}/{numberText(scaled.length, isFa)}
                    </span>
                    <ChevronDown size={13} className={cn("transition-transform", mobileIngredientsOpen && "rotate-180")} aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-expanded={desktopIngredientsOpen}
                    onClick={onToggleDesktopIngredients}
                    className={cn(
                      "hidden !min-h-8 h-8 items-center gap-1.5 rounded-base border border-border/70 px-2.5 py-1 font-body text-xs font-semibold !shadow-none transition-colors lg:inline-flex",
                      desktopIngredientsOpen ? "bg-mustard text-ink-on-accent" : "bg-cream text-ink hover:bg-surface-dim",
                    )}
                  >
                    <ListChecks size={14} aria-hidden />
                    <span>{isFa ? "مواد لازم" : "Ingredients"}</span>
                    <span dir="ltr" className="font-mono text-[10px] opacity-80">
                      {numberText(checked.size, isFa)}/{numberText(scaled.length, isFa)}
                    </span>
                  </button>
                </>
              )}

              <button
                type="button"
                aria-expanded={quickTimerMenuOpen}
                onClick={onToggleQuickTimerMenu}
                className={cn(
                  "inline-flex !min-h-8 h-8 items-center gap-1 rounded-base border border-border/70 px-2.5 py-1 font-body text-xs font-semibold !shadow-none transition-colors",
                  quickTimerMenuOpen ? "bg-mustard text-ink-on-accent" : "bg-cream text-ink hover:bg-surface-dim",
                )}
              >
                <Timer size={14} aria-hidden />
                <span>{isFa ? "+ زمان‌سنج" : "+ Timer"}</span>
              </button>

              <button
                type="button"
                onClick={onCompleteAll}
                className="inline-flex !min-h-8 h-8 items-center gap-1 rounded-base border border-line bg-transparent px-2.5 py-1 font-body text-[11px] font-semibold text-ink-soft !shadow-none transition-colors hover:border-border hover:bg-surface-dim hover:text-ink"
              >
                <CheckCheck size={13} aria-hidden />
                <span>{isFa ? "تکمیل همه" : "Complete all"}</span>
              </button>
            </div>
          </div>

          {quickTimerMenuOpen && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-base border border-line bg-cream px-2.5 py-2">
              <span className="font-body text-[11px] font-semibold text-ink-soft">
                {isFa ? "زمان‌سنج سریع:" : "Quick timer:"}
              </span>
              {quickTimers.map((preset) => (
                <button
                  key={preset.seconds}
                  type="button"
                  onClick={() =>
                    onAddQuickTimer(
                      preset.seconds,
                      `زمان‌سنج ${preset.labelFa.replace("+", "")}`,
                      `${preset.labelEn.replace("+", "")} timer`,
                    )
                  }
                  className="inline-flex !min-h-7 h-7 items-center rounded-base border border-border/70 bg-surface px-2.5 font-mono text-[11px] font-bold text-ink !shadow-none hover:bg-mustard hover:text-ink-on-accent"
                >
                  {isFa ? preset.labelFa : preset.labelEn}
                </button>
              ))}
            </div>
          )}

          <div
            role="progressbar"
            aria-label={isFa ? `پیشرفت مراحل ${guidedModeLabel(guidedMode, true)}` : `${guidedModeLabel(guidedMode, false)} progress`}
            aria-valuemin={1}
            aria-valuemax={Math.max(1, total)}
            aria-valuenow={index + 1}
            className="h-2 overflow-hidden rounded-base border border-border bg-surface-dim"
          >
            <div className="h-full bg-[var(--vertical-primary)] transition-[width] duration-200" style={{ width: ((index + 1) / Math.max(1, total)) * 100 + "%" }} />
          </div>

          {total > 1 && (
            <div className="flex items-center gap-1 overflow-x-auto pt-0.5 pb-0.5">
              {Array.from({ length: total }, (_, idx) => {
                const active = idx === index;
                const done = stepDoneState[idx];
                return (
                  <button
                    key={`jump-${idx}`}
                    type="button"
                    onClick={() => onSelectStep(idx)}
                    aria-current={active ? "step" : undefined}
                    aria-label={isFa ? `رفتن به مرحلهٔ ${numberText(idx + 1, true)}` : `Go to step ${idx + 1}`}
                    className={cn(
                      "inline-flex !min-h-7 h-7 min-w-7 shrink-0 items-center justify-center rounded-base border px-1.5 font-mono text-[11px] font-bold !shadow-none transition-colors",
                      active
                        ? "border-border bg-[var(--vertical-primary)] text-[var(--vertical-text)]"
                        : done
                          ? "border-border/60 bg-ink text-cream"
                          : "border-line bg-cream text-ink-soft hover:border-border hover:text-ink",
                    )}
                  >
                    {done && !active ? <Check size={12} aria-hidden /> : numberText(idx + 1, isFa)}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Mobile collapsible scaled ingredients drawer */}
      {scaled.length > 0 && mobileIngredientsOpen && (
        <div className="max-h-[42dvh] shrink-0 overflow-y-auto border-b-2 border-border bg-surface-dim px-4 py-3 lg:hidden">
          <div className="mx-auto max-w-6xl">
            <IngredientsReferenceList
              isFa={isFa}
              mode={mode}
              scaled={scaled}
              checked={checked}
              activeIngredientIndices={activeIngredientIndices}
              displayUnit={displayUnit}
              onDisplayUnitChange={onDisplayUnitChange}
              onToggle={onToggleIngredient}
            />
          </div>
        </div>
      )}

      {/* Workspace: large active step focus card + optional live ingredients reference on desktop */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div
          className={cn(
            "mx-auto grid w-full max-w-6xl items-start gap-6 px-4 py-5 sm:px-6 sm:py-7 lg:py-8",
            scaled.length > 0 && desktopIngredientsOpen && "lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.9fr)]",
          )}
        >
          <div className="min-w-0 space-y-4">
            <article className="surface-raised flex flex-col gap-5 bg-surface p-5 sm:p-7 lg:p-8">
              <p aria-live="polite" aria-atomic="true" className="sr-only">
                {isFa
                  ? "مرحلهٔ " + toPersianDigits(String(index + 1)) + " از " + toPersianDigits(String(total))
                  : "Step " + (index + 1) + " of " + total}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-3">
                <h2 id="cook-step-title" className="font-mono text-xs font-bold uppercase tracking-[0.16em] text-ink-soft">
                  {stepLabel}
                </h2>
                {stageLabel && (
                  <span className="rounded-base border border-[var(--vertical-primary)]/50 bg-[var(--vertical-muted)] px-2.5 py-0.5 font-body text-xs font-bold text-ink">
                    {stageLabel}
                  </span>
                )}
              </div>

              {brewStageModel ? (
                <BrewLineStage
                  model={brewStageModel}
                  isFa={isFa}
                  stepIngredients={stepIngredients}
                  onToggleIngredient={onToggleIngredient}
                />
              ) : (
                <CookPixelStage
                  scene={pixelScene}
                  isFa={isFa}
                  variant={step.image ? "compact" : "stage"}
                  timerRunning={Boolean(timer?.running)}
                  waterAdded={waterAdded}
                  cues={stepCues}
                  stepIngredients={stepIngredients}
                  onToggleIngredient={onToggleIngredient}
                />
              )}

              <p dir="auto" className="cook-text max-w-[68ch] font-body text-ink">
                {text || (isFa ? "برای این مرحله توضیحی ثبت نشده است." : "No instructions are available for this step.")}
              </p>

              {waterAdded !== undefined && (
                <div className="flex flex-wrap items-center gap-3 rounded-base border-s-4 border-s-[var(--vertical-primary)] bg-surface-dim px-4 py-3 font-body text-sm font-semibold">
                  <span>
                    {isFa ? "آب این ریزش" : "Water for this pour"}:{" "}
                    <span dir="ltr" className="font-mono font-bold">{numberText(formatAmount(waterAdded), isFa)} g</span>
                  </span>
                  {cumulativeWaterG !== undefined && (
                    <span className="text-xs font-normal text-ink-soft">
                      ({isFa ? "مجموع تا اینجا" : "Total so far"}:{" "}
                      <span dir="ltr" className="font-mono font-bold text-ink">{numberText(formatAmount(cumulativeWaterG), isFa)} g</span>)
                    </span>
                  )}
                </div>
              )}

              {step.image && (
                <img
                  src={step.image}
                  alt=""
                  width={800}
                  height={600}
                  className="max-h-[min(42vh,28rem)] w-full rounded-base border-2 border-border bg-cream object-contain object-center shadow-hard-sm sm:object-cover"
                />
              )}

              {durationSeconds !== undefined && (
                <button
                  type="button"
                  onClick={() => onTimer(durationSeconds)}
                  aria-label={timerLabel}
                  className={cn(buttonBase, "min-h-14 w-full max-w-sm justify-start bg-mustard px-4 text-ink-on-accent hover:bg-mustard/90 sm:w-auto")}
                >
                  {timer?.running ? <Pause size={19} aria-hidden /> : <Timer size={19} aria-hidden />}
                  <span className="flex-1 text-start">{timerLabel}</span>
                  <span dir="ltr" className="font-mono text-sm font-bold">
                    {timer ? clockText(timer.remaining, isFa) : clockText(durationSeconds, isFa)}
                  </span>
                </button>
              )}
            </article>

            {nextStep && (
              <div className="rounded-base border border-line bg-surface-dim/85 px-4 py-3">
                <p className="font-body text-[11px] font-bold text-ink-soft">
                  {isFa ? "مرحلهٔ بعدی" : "Up next"}
                </p>
                <p dir="auto" className="mt-1 line-clamp-2 font-body text-xs leading-6 text-ink-soft">
                  {nextText}
                </p>
              </div>
            )}
          </div>

          {scaled.length > 0 && desktopIngredientsOpen && (
            <aside className="hidden min-w-0 rounded-base border-2 border-border bg-surface p-4 shadow-hard-sm lg:sticky lg:top-0 lg:block">
              <IngredientsReferenceList
                isFa={isFa}
                mode={mode}
                scaled={scaled}
                checked={checked}
                activeIngredientIndices={activeIngredientIndices}
                displayUnit={displayUnit}
                onDisplayUnitChange={onDisplayUnitChange}
                onToggle={onToggleIngredient}
              />
            </aside>
          )}
        </div>
      </div>
    </section>
  );
}

function StepNavigation({
  index,
  total,
  isFa,
  guidedMode,
  onPrevious,
  onNext,
}: {
  index: number;
  total: number;
  isFa: boolean;
  guidedMode: GuidedMode;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const last = index >= total - 1;
  return (
    <footer className="z-10 shrink-0 border-t-2 border-border bg-surface px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:px-6">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-2.5 sm:gap-3">
        <button
          type="button"
          disabled={index === 0}
          onClick={onPrevious}
          className={cn(buttonBase, "min-h-14 bg-surface text-ink hover:bg-surface-dim disabled:translate-y-0 sm:min-h-16")}
        >
          {isFa ? <ChevronRight size={19} aria-hidden /> : <ChevronLeft size={19} aria-hidden />}
          {isFa ? "مرحلهٔ قبل" : "Previous"}
        </button>
        <button
          type="button"
          onClick={onNext}
          className={cn(
            buttonBase,
            "min-h-14 shadow-hard-sm sm:min-h-16",
            last
              ? "bg-brand-deep text-surface hover:bg-brand-deep/90"
              : "border-s-4 border-s-[var(--vertical-primary)] bg-ink text-cream hover:bg-ink/90",
          )}
        >
          {last ? guidedModeFinishLabel(guidedMode, isFa) : (isFa ? "مرحلهٔ بعد" : "Next step")}
          {isFa ? <ChevronLeft size={19} aria-hidden /> : <ChevronRight size={19} aria-hidden />}
        </button>
      </div>
    </footer>
  );
}

function TimerDock({
  timers,
  open,
  isFa,
  onToggle,
  onAction,
}: {
  timers: CookTimer[];
  open: boolean;
  isFa: boolean;
  onToggle: () => void;
  onAction: (id: string, action: "toggle" | "reset" | "restart" | "addMinute" | "remove") => void;
}) {
  if (!timers.length) return null;
  const nearest = timers.reduce((current, timer) => timer.remaining < current.remaining ? timer : current, timers[0]);
  const completed = timers.filter(isComplete).length;

  return (
    <section className="z-10 shrink-0 border-t border-line bg-surface">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="cook-timer-panel"
        onClick={onToggle}
        className="flex min-h-11 w-full items-center justify-between gap-3 px-4 text-start hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink sm:px-6"
      >
        <span className="flex min-w-0 items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider">
          <Timer size={16} aria-hidden />
          <span>{isFa ? "زمان‌سنج‌ها" : "Timers"}</span>
          <span className="rounded-base border border-line px-1.5 py-0.5">{numberText(timers.length, isFa)}</span>
          {completed > 0 && <span className="border-s-2 border-s-[var(--vertical-primary)] ps-2 text-brand-deep">{isFa ? "تمام‌شده: " : "Done: "}{numberText(completed, isFa)}</span>}
        </span>
        <span
          dir="ltr"
          className={cn(
            "shrink-0 rounded-base border-2 border-border px-2.5 py-0.5 font-mono text-sm font-bold shadow-hard-xs",
            completed > 0 ? "bg-brand-deep text-surface" : "bg-mustard text-ink-on-accent",
          )}
        >
          {clockText(nearest.remaining, isFa)}
        </span>
      </button>
      {open && (
        <ul id="cook-timer-panel" className="max-h-[32dvh] divide-y divide-line overflow-y-auto border-t border-line bg-surface">
          {timers.map((timer) => {
            const complete = isComplete(timer);
            const toggleLabel = complete
              ? (isFa ? "شروع دوبارهٔ " : "Restart ") + timer.label
              : timer.running
                ? (isFa ? "مکث " : "Pause ") + timer.label
                : timer.remaining < timer.duration
                  ? (isFa ? "ادامهٔ " : "Resume ") + timer.label
                  : (isFa ? "شروع " : "Start ") + timer.label;
            return (
              <li key={timer.id} className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-2.5 sm:px-6">
                <span className="min-w-0 flex-1 truncate font-body text-sm font-semibold">{timer.label}</span>
                <span
                  dir="ltr"
                  aria-live={complete ? "assertive" : "off"}
                  className={cn(
                    "rounded-base border-2 border-border px-2.5 py-1 font-mono text-base font-bold tabular-nums shadow-hard-xs",
                    complete
                      ? "bg-brand-deep text-surface"
                      : timer.running
                        ? "bg-mustard text-ink-on-accent"
                        : "bg-surface-dim text-ink",
                  )}
                >
                  {clockText(timer.remaining, isFa)}
                </span>
                <button
                  type="button"
                  aria-label={toggleLabel}
                  onClick={() => onAction(timer.id, complete ? "restart" : "toggle")}
                  className={cn(buttonBase, "size-10 min-h-10 bg-surface px-0 hover:bg-surface-dim")}
                >
                  {complete ? <RotateCcw size={16} aria-hidden /> : timer.running ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
                </button>
                <button
                  type="button"
                  aria-label={(isFa ? "افزودن ۱ دقیقه به " : "Add 1 minute to ") + timer.label}
                  onClick={() => onAction(timer.id, "addMinute")}
                  className={cn(buttonBase, "h-10 min-h-10 bg-surface px-2.5 text-[11px] hover:bg-surface-dim")}
                >
                  +{numberText(1, isFa)}{isFa ? "د" : "m"}
                </button>
                {!complete && (
                  <button
                    type="button"
                    aria-label={(isFa ? "بازنشانی " : "Reset ") + timer.label}
                    disabled={timer.remaining === timer.duration && !timer.running}
                    onClick={() => onAction(timer.id, "reset")}
                    className={cn(buttonBase, "size-10 min-h-10 bg-surface px-0 hover:bg-surface-dim")}
                  >
                    <RotateCcw size={15} aria-hidden />
                  </button>
                )}
                <button
                  type="button"
                  aria-label={(isFa ? "حذف " : "Remove ") + timer.label}
                  onClick={() => onAction(timer.id, "remove")}
                  className={cn(buttonBase, "size-10 min-h-10 bg-surface px-0 text-ink-soft hover:bg-surface-dim hover:text-ink")}
                >
                  <X size={15} aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function CookDoneExtras({
  recipe,
  variation,
  isFa,
  buttonBase,
  onReset,
  onShare,
}: {
  recipe: RecipeFamily;
  variation: Variation;
  isFa: boolean;
  buttonBase: string;
  onReset: () => void;
  onShare: () => void;
}) {
  const fav = useOptionalFavorites();
  const isSaved = fav?.isFavorite(recipe.slug) ?? false;
  const loggedRef = useRef(false);
  const cookEntryIdRef = useRef<string | null>(null);
  const [note, setNote] = useState("");
  const [noteSaved, setNoteSaved] = useState(false);

  useEffect(() => {
    if (loggedRef.current) return;
    loggedRef.current = true;
    const recorded = logCookCompletion({
      recipeSlug: recipe.slug,
      variationSlug: variation.slug,
      titleFa: recipe.title_fa,
      titleEn: recipe.title_en,
      variationFa: variation.name_fa,
      variationEn: variation.name_en,
      vertical: recipe.vertical,
    });
    cookEntryIdRef.current = recorded.id;
  }, [
    recipe.slug,
    recipe.title_en,
    recipe.title_fa,
    recipe.vertical,
    variation.name_en,
    variation.name_fa,
    variation.slug,
  ]);

  const linkedToolSlugs = [
    ...(variation.related_tool_ids ?? []),
    ...(recipe.related_tool_ids ?? []),
  ].filter((slug, index, arr) => arr.indexOf(slug) === index);
  const tools = linkedToolSlugs
    .map((slug) => CALCULATORS.find((item) => item.slug === slug && item.status === "live"))
    .filter((item): item is (typeof CALCULATORS)[number] => Boolean(item))
    .slice(0, 2);

  function onSaveNote(event: React.FormEvent) {
    event.preventDefault();
    if (!cookEntryIdRef.current) return;
    saveCookNote(cookEntryIdRef.current, note);
    setNoteSaved(true);
  }

  return (
    <div className="mt-3 w-full space-y-4">
      <div className="flex w-full flex-col gap-2.5 sm:flex-row">
        <Link
          href={variationHref(recipe.slug, variation.slug)}
          className={cn(buttonBase, "min-h-12 flex-1 bg-brand-deep text-surface hover:bg-brand-deep/90")}
        >
          {isFa ? "بازگشت به همین نسخه" : "Back to this variation"}
        </Link>
        <Link
          href={`${variationHref(recipe.slug, variation.slug)}#comments`}
          className={cn(buttonBase, "min-h-12 flex-1 bg-mustard text-ink-on-accent hover:bg-mustard/90")}
        >
          <MessageSquare size={16} aria-hidden />
          {isFa ? "ثبت تجربهٔ پخت" : "Share cook note"}
        </Link>
      </div>

      <form
        onSubmit={onSaveNote}
        className="rounded-base border-2 border-line bg-cream/80 p-3 text-start"
      >
        <label
          htmlFor="cook-personal-note"
          className="mb-1.5 block font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft"
        >
          {isFa ? "یادداشت شخصی این پخت (دفترچه من)" : "Personal bake note (my kitchen log)"}
        </label>
        <div className="flex gap-2">
          <input
            id="cook-personal-note"
            type="text"
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setNoteSaved(false);
            }}
            maxLength={240}
            placeholder={
              isFa
                ? "مثلاً: ۵ دقیقه بیشتر پختم، فوق‌العاده ترد شد…"
                : "e.g. Baked 5 min longer, extra crispy…"
            }
            className="min-w-0 flex-1 rounded-base border-2 border-border bg-surface px-3 py-2 text-xs text-ink placeholder:text-ink-soft/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <button
            type="submit"
            disabled={!note.trim()}
            className={cn(
              buttonBase,
              "min-h-10 shrink-0 bg-ink px-3 text-xs text-cream hover:bg-ink/90 disabled:opacity-50",
            )}
          >
            {noteSaved
              ? isFa
                ? "ذخیره شد"
                : "Saved"
              : isFa
                ? "ذخیره در دفترچه پخت"
                : "Save to cook log"}
          </button>
        </div>
        <div className="mt-2 flex items-center justify-end">
          <Link
            href="/me?tab=activity"
            className="font-mono text-[10px] font-bold text-brand-deep underline underline-offset-4"
          >
            {isFa ? "مشاهده دفترچه پخت در حساب من" : "Open kitchen log in /me"}
          </Link>
        </div>
      </form>

      <div className="flex w-full flex-wrap items-center justify-center gap-2">
        <CookStoryCardButton
          recipe={recipe}
          variation={variation}
          note={note}
          isFa={isFa}
          buttonBase={buttonBase}
        />
        {fav && (
          <button
            type="button"
            onClick={() => fav.toggleFavorite(recipe.slug)}
            aria-pressed={isSaved}
            className={cn(
              buttonBase,
              "min-h-11 bg-surface px-3.5 text-xs hover:bg-surface-dim",
              isSaved && "bg-mustard text-ink-on-accent",
            )}
          >
            <Heart size={15} className={cn(isSaved && "fill-current")} aria-hidden />
            {isSaved ? (isFa ? "ذخیره‌شده" : "Saved") : (isFa ? "ذخیرهٔ دستور" : "Save recipe")}
          </button>
        )}
        <button
          type="button"
          onClick={onReset}
          className={cn(buttonBase, "min-h-11 bg-surface px-3.5 text-xs hover:bg-surface-dim")}
        >
          <RotateCcw size={15} aria-hidden />
          {isFa ? "شروع دوباره" : "Start again"}
        </button>
        <button
          type="button"
          onClick={onShare}
          aria-label={isFa ? "اشتراک پیوند" : "Share variation"}
          className={cn(buttonBase, "min-h-11 bg-surface px-3.5 text-xs hover:bg-surface-dim")}
        >
          <Share2 size={15} aria-hidden />
          {isFa ? "اشتراک پیوند" : "Share"}
        </button>
      </div>

      {tools.length > 0 && (
        <div className="rounded-base border-2 border-line bg-cream/70 p-3 text-start">
          <p className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
            <Wrench size={13} aria-hidden />
            {isFa ? "ابزارهای پیشنهادی برای دفعهٔ بعد" : "Recommended tools for next time"}
          </p>
          <div className="flex flex-wrap gap-2">
            {tools.map((tool) => (
              <Link
                key={tool.slug}
                href={`/tools/${tool.slug}`}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-base border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-ink transition-colors hover:bg-mustard hover:text-ink-on-accent"
              >
                {isFa ? tool.nameFa : tool.nameEn}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
