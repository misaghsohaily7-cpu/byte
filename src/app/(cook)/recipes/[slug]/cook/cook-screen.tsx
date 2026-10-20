"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CookingPot,
  Languages,
  Moon,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Share2,
  Timer,
  X,
  Sun,
} from "lucide-react";

import { getIngredient, type RecipeFamily } from "@/data/client";
import { useLanguage } from "@/context/language-context";
import { useTheme } from "@/components/system/theme-provider";
import { useToast } from "@/hooks/use-toast";
import { toPersianDigits } from "@/lib/design/numbers";
import { cn } from "@/lib/utils";
import {
  formatAmount,
  hasFormula,
  scaleIngredients,
  type CookFormula,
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
  "inline-flex min-h-12 items-center justify-center gap-2 border-2 border-ink px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider outline-none transition-[transform,background-color,color] focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--vertical-primary)] active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45";

export function CookScreen({ recipe, variation }: { recipe: RecipeFamily; variation: Variation }) {
  const { isFa, toggle: toggleLanguage } = useLanguage();
  const { theme, toggle: toggleTheme } = useTheme();
  const { toast } = useToast();
  const router = useRouter();
  const dir = isFa ? "rtl" : "ltr";

  const [phase, setPhase] = useState<Phase>("prep");
  const [stepIndex, setStepIndex] = useState(0);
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
      servings: recipe.servings ?? 4,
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
    servings: recipe.servings && recipe.servings > 0 ? recipe.servings : 4,
    pieces: formula.targetPieces || 1,
    weightPerPieceG: formula.targetWeightPerPieceG || 500,
    cups: 1,
  });
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const scaled = useMemo(() => scaleIngredients(formula, target), [formula, target]);
  const steps = variation.steps;
  const step = steps[stepIndex];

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
    if (stepIndex >= steps.length - 1) setPhase("done");
    else setStepIndex((index) => index + 1);
  }, [stepIndex, steps.length]);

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

  const toggleCheck = (index: number) => {
    setChecked((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const exit = () => {
    setExitOpen(false);
    router.push(variationHref(recipe.slug, variation.slug));
  };

  const toggleStepTimer = (index: number, minutes: number) => {
    const id = "step-" + index;
    setTimers((current) => {
      const timer = current.find((item) => item.id === id);
      if (!timer) {
        const fresh = createTimer(id, (isFa ? "مرحله " : "Step ") + (index + 1), minutes * 60);
        return reduceTimers([...current, fresh], { type: "start", id });
      }
      if (isComplete(timer)) {
        return reduceTimers(reduceTimers(current, { type: "reset", id }), { type: "start", id });
      }
      return reduceTimers(current, { type: timer.running ? "pause" : "start", id });
    });
    setTimerShelfOpen(true);
  };

  const timerAction = (id: string, action: "toggle" | "reset" | "restart") => {
    setTimers((current) => {
      const timer = current.find((item) => item.id === id);
      if (!timer) return current;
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
        description: isFa ? "دوباره تلاش کن یا پیوند دستور را کپی کن." : "Try again or copy the recipe link.",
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
      <header className="z-10 flex shrink-0 items-center justify-between gap-3 border-b-2 border-ink bg-surface px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center border-2 border-ink border-s-4 border-s-[var(--vertical-primary)] bg-ink text-cream">
            <CookingPot size={20} aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="font-mono text-[9px] font-bold uppercase tracking-[0.18em] text-ink-soft">BYTE / COOK.MODE</p>
            <h1 className="truncate font-display text-base font-bold sm:text-lg">
              {isFa ? recipe.title_fa : recipe.title_en}
            </h1>
            <p className="truncate font-body text-xs text-ink-soft">
              {isFa ? variation.name_fa : variation.name_en}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {wake && (
            <span className="hidden items-center gap-1 border border-line px-2 py-1 font-mono text-[10px] text-ink-soft sm:inline-flex">
              <Sun size={13} aria-hidden />{isFa ? "صفحه روشن" : "Screen on"}
            </span>
          )}
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={isFa ? "Switch language to English" : "تغییر زبان به فارسی"}
            title={isFa ? "English" : "فارسی"}
            className={cn(buttonBase, "h-11 min-h-11 min-w-14 gap-1.5 px-2 text-ink hover:bg-surface-dim")}
          >
            <Languages size={16} aria-hidden />
            <span dir="ltr" className="text-[10px]">{isFa ? "EN" : "FA"}</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? (isFa ? "رفتن به حالت روشن" : "Switch to light mode") : (isFa ? "رفتن به حالت تاریک" : "Switch to dark mode")}
            title={theme === "dark" ? (isFa ? "حالت روشن" : "Light mode") : (isFa ? "حالت تاریک" : "Dark mode")}
            className={cn(buttonBase, "size-11 min-h-11 px-0 text-ink hover:bg-surface-dim")}
          >
            {theme === "dark" ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
          </button>
          <button
            type="button"
            onClick={() => setExitOpen(true)}
            aria-label={isFa ? "خروج از حالت آشپزی" : "Exit Cook Mode"}
            className={cn(buttonBase, "size-11 min-h-11 px-0 text-ink hover:bg-surface-dim")}
          >
            <X size={19} aria-hidden />
          </button>
        </div>
      </header>

      <PhaseStrip phase={phase} isFa={isFa} />

      {phase === "prep" && (
        <PrepPanel
          isFa={isFa}
          mode={formula.measureMode}
          hasRows={hasRows}
          target={target}
          setTarget={setTarget}
          scaled={scaled}
          checked={checked}
          onToggle={toggleCheck}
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
          step={step}
          index={stepIndex}
          total={steps.length}
          isFa={isFa}
          timer={timers.find((item) => item.id === "step-" + stepIndex)}
          onTimer={() => {
            if (typeof step.timer_min === "number") toggleStepTimer(stepIndex, step.timer_min);
          }}
        />
      )}

      {phase === "cook" && !step && (
        <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          <p className="font-display text-xl font-bold">{isFa ? "مرحله‌ای برای نمایش نیست" : "No cooking steps available"}</p>
          <p className="max-w-prose font-body text-sm text-ink-soft">
            {isFa ? "این دستور هنوز مرحلهٔ پخت ندارد. می‌توانی به نسخهٔ دستور برگردی." : "This recipe has no cooking steps yet. You can return to its variation."}
          </p>
          <Link className={cn(buttonBase, "bg-ink text-cream")} href={variationHref(recipe.slug, variation.slug)}>
            {isFa ? "بازگشت به دستور" : "Back to variation"}
          </Link>
        </section>
      )}

      {phase === "done" && (
        <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-y-auto px-5 pt-8 pb-[calc(env(safe-area-inset-bottom)+2rem)] text-center">
          <span className="flex size-16 items-center justify-center border-2 border-ink border-s-4 border-s-[var(--vertical-primary)] bg-ink text-cream">
            <Check size={30} aria-hidden />
          </span>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">BYTE / DONE</p>
          <h2 className="font-display text-3xl font-bold sm:text-4xl">{isFa ? "نوش جان!" : "Enjoy your meal!"}</h2>
          <p className="font-body text-lg">{isFa ? recipe.title_fa : recipe.title_en}</p>
          <p className="font-body text-sm text-ink-soft">{isFa ? variation.name_fa : variation.name_en}</p>
          {recipe.author && (
            <p className="font-mono text-xs text-ink-soft">{isFa ? "اثر" : "By"} {recipe.author.name}</p>
          )}
          <div className="mt-2 flex w-full max-w-md flex-col gap-3 sm:flex-row">
            <Link
              href={variationHref(recipe.slug, variation.slug)}
              className={cn(buttonBase, "min-h-14 flex-1 bg-ink text-cream hover:bg-ink/90")}
            >
              {isFa ? "بازگشت به همین نسخه" : "Back to this variation"}
            </Link>
            <button
              type="button"
              onClick={share}
              className={cn(buttonBase, "min-h-14 flex-1 bg-surface hover:bg-surface-dim")}
            >
              <Share2 size={17} aria-hidden /> {isFa ? "اشتراک پیوند" : "Share variation"}
            </button>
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
          index={stepIndex}
          total={steps.length}
          isFa={isFa}
          onPrevious={() => setStepIndex((index) => Math.max(0, index - 1))}
          onNext={goNext}
        />
      )}

      <AlertDialog open={exitOpen} onOpenChange={setExitOpen}>
        <AlertDialogContent className="surface-raised max-w-sm" dir={dir}>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-lg font-bold">
              {isFa ? "از حالت آشپزی خارج می‌شوی؟" : "Leave Cook Mode?"}
            </AlertDialogTitle>
            <AlertDialogDescription className="font-body text-sm text-ink-soft">
              {isFa ? "زمان‌سنج‌ها با خروج متوقف می‌شوند." : "Timers stop when you leave."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs uppercase">
              {isFa ? "ادامهٔ آشپزی" : "Keep cooking"}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                exit();
              }}
              className="border-2 border-ink border-s-4 border-s-[var(--vertical-primary)] bg-ink font-mono text-xs uppercase text-cream hover:bg-ink/90"
            >
              {isFa ? "خروج" : "Exit"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}

function PhaseStrip({ phase, isFa }: { phase: Phase; isFa: boolean }) {
  const phases: { key: Phase; fa: string; en: string }[] = [
    { key: "prep", fa: "آماده‌سازی", en: "Prep" },
    { key: "cook", fa: "پخت", en: "Cook" },
    { key: "done", fa: "پایان", en: "Done" },
  ];
  const currentIndex = phases.findIndex((item) => item.key === phase);
  return (
    <nav aria-label={isFa ? "پیشرفت حالت آشپزی" : "Cook Mode progress"} className="shrink-0 border-b border-line bg-cream px-4 py-2 sm:px-6">
      <ol className="mx-auto flex max-w-6xl items-center gap-2">
        {phases.map((item, index) => {
          const active = index === currentIndex;
          const complete = index < currentIndex;
          return (
            <li key={item.key} aria-current={active ? "step" : undefined} className="flex min-w-0 flex-1 items-center gap-2">
              <span className={cn(
                "flex size-6 shrink-0 items-center justify-center border font-mono text-[10px] font-bold",
                active ? "border-ink border-s-4 border-s-[var(--vertical-primary)] bg-ink text-cream" :
                  complete ? "border-ink bg-ink text-cream" : "border-line bg-surface text-ink-soft",
              )}>
                {complete ? <Check size={13} aria-hidden /> : numberText(index + 1, isFa)}
              </span>
              <span className={cn("truncate font-mono text-[10px] uppercase tracking-wider", active ? "font-bold text-ink" : "text-ink-soft")}>
                {isFa ? item.fa : item.en}
              </span>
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
  display,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  isFa: boolean;
  min?: number;
  max?: number;
  display?: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label={(isFa ? "کم‌کردن " : "Decrease ") + label}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        className={cn(buttonBase, "size-12 min-h-12 px-0 bg-surface hover:bg-surface-dim")}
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
        onClick={() => onChange(Math.min(max, value + 1))}
        className={cn(buttonBase, "size-12 min-h-12 px-0 bg-surface hover:bg-surface-dim")}
      >
        <Plus size={18} aria-hidden />
      </button>
    </div>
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
  onStart,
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
  onStart: () => void;
  stepsAvailable?: boolean;
}) {
  const countLabel = isFa ? "مواد" : "ingredients";
  return (
    <>
      <section className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto grid w-full max-w-6xl gap-5 p-4 sm:gap-6 sm:p-6 lg:grid-cols-[minmax(16rem,0.8fr)_minmax(0,1.2fr)] lg:gap-8 lg:p-8">
          <section className="surface-raised h-fit space-y-5 p-4 sm:p-5">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-ink-soft">
                {isFa ? "۰۱ / آماده‌سازی" : "01 / PREP"}
              </p>
              <h2 className="mt-1 font-display text-xl font-bold">{isFa ? "مقدارها را تنظیم کن" : "Set your amounts"}</h2>
            </div>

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
                  <Stepper label={isFa ? "وزن" : "weight"} value={target.weightPerPieceG ?? 500} onChange={(value) => setTarget((current) => ({ ...current, weightPerPieceG: value }))} isFa={isFa} min={50} max={2000} display={String(target.weightPerPieceG ?? 500)} />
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
          </section>

          <section className="min-w-0">
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-ink-soft">
                  {isFa ? "۰۲ / مواد اولیه" : "02 / INGREDIENTS"}
                </p>
                <h2 className="mt-1 font-display text-xl font-bold">{isFa ? "مواد را آماده کن" : "Gather your ingredients"}</h2>
              </div>
              <span className="shrink-0 border border-line px-2 py-1 font-mono text-xs text-ink-soft">
                {numberText(checked.size, isFa)} / {numberText(scaled.length, isFa)} {countLabel}
              </span>
            </div>

            <ul className="space-y-2">
              {scaled.length === 0 ? (
                <li className="border-2 border-dashed border-line bg-surface p-5 text-center font-body text-sm text-ink-soft">
                  {isFa ? "ماده‌ای برای نمایش ثبت نشده است." : "No ingredients are available for this variation."}
                </li>
              ) : (
                scaled.map((row, index) => {
                  const ingredient = getIngredient(row.ingredient);
                  const name = ingredient ? (isFa ? ingredient.name_fa : ingredient.name_en) : row.ingredient;
                  const on = checked.has(index);
                  const amount = numberText(formatAmount(row.scaled), isFa);
                  return (
                    <li key={row.ingredient + "-" + index}>
                      <button
                        type="button"
                        onClick={() => onToggle(index)}
                        aria-pressed={on}
                        className={cn(
                          "group flex min-h-14 w-full items-center gap-3 border-2 border-ink px-3 py-2 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vertical-primary)] focus-visible:ring-offset-2",
                          on ? "bg-[var(--vertical-primary)]/15" : "bg-surface hover:bg-surface-dim",
                        )}
                      >
                        <span aria-hidden className={cn("flex size-7 shrink-0 items-center justify-center border-2 border-ink", on ? "bg-ink text-cream" : "bg-cream text-ink")}>
                          {on && <Check size={16} aria-hidden />}
                        </span>
                        <span dir="auto" className={cn("min-w-0 flex-1 font-body text-base", on && "line-through decoration-2 decoration-ink-soft")}>{name}</span>
                        <span dir="ltr" className="shrink-0 font-mono text-sm font-bold text-ink-soft">{amount} {row.displayUnit}</span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </section>
        </div>
      </section>

      <footer className="shrink-0 border-t-2 border-ink bg-surface px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {!stepsAvailable && (
            <p className="font-body text-xs text-ink-soft">
              {isFa ? "برای این رسپی هنوز مرحلهٔ پخت ثبت نشده است." : "This recipe has no cooking steps yet."}
            </p>
          )}
          <button
            type="button"
            onClick={onStart}
            disabled={!stepsAvailable}
            className={cn(buttonBase, "min-h-14 w-full border-s-4 border-s-[var(--vertical-primary)] bg-ink px-5 text-sm text-cream hover:bg-ink/90 disabled:shadow-none sm:ms-auto sm:w-auto sm:min-w-56")}
          >
            <Play size={18} aria-hidden /> {isFa ? "شروع پخت" : "Start cooking"}
          </button>
        </div>
      </footer>
    </>
  );
}

function CookStep({
  step,
  index,
  total,
  isFa,
  timer,
  onTimer,
}: {
  step: Variation["steps"][number];
  index: number;
  total: number;
  isFa: boolean;
  timer?: CookTimer;
  onTimer: () => void;
}) {
  const text = isFa ? step.text_fa : step.text_en;
  const stepLabel = isFa ? "مرحلهٔ " + numberText(index + 1, isFa) : "Step " + numberText(index + 1, isFa);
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
      <div className="shrink-0 border-b border-line bg-surface px-4 py-3 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <div className="mb-2 flex items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
            <span>{stepLabel}</span>
            <span dir="ltr">{numberText(index + 1, isFa)} / {numberText(total, isFa)}</span>
          </div>
          <div
            role="progressbar"
            aria-label={isFa ? "پیشرفت مراحل پخت" : "Cooking step progress"}
            aria-valuemin={1}
            aria-valuemax={Math.max(1, total)}
            aria-valuenow={index + 1}
            className="h-2 overflow-hidden border border-ink bg-surface-dim"
          >
          <div className="h-full bg-ink transition-[width] duration-200" style={{ width: ((index + 1) / Math.max(1, total)) * 100 + "%" }} />
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <article className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-5 py-6 sm:px-8 sm:py-8 lg:px-12 lg:py-10">
          <p aria-live="polite" aria-atomic="true" className="sr-only">
            {isFa
              ? "مرحلهٔ " + toPersianDigits(String(index + 1)) + " از " + toPersianDigits(String(total))
              : "Step " + (index + 1) + " of " + total}
          </p>
          <h2 id="cook-step-title" className="font-mono text-xs font-bold uppercase tracking-[0.16em] text-ink-soft">{stepLabel}</h2>
          <p dir="auto" className="cook-text max-w-[68ch] font-body text-ink">
            {text || (isFa ? "برای این مرحله توضیحی ثبت نشده است." : "No instructions are available for this step.")}
          </p>
          {step.image && (
            <img
              src={step.image}
              alt=""
              className="max-h-[min(42vh,30rem)] w-full border-2 border-ink bg-surface object-contain object-center sm:object-cover"
            />
          )}
          {typeof step.timer_min === "number" && step.timer_min > 0 && (
            <button
              type="button"
              onClick={onTimer}
              aria-label={timerLabel}
              className={cn(buttonBase, "min-h-14 w-full max-w-sm justify-start bg-surface px-4 text-ink hover:bg-surface-dim sm:w-auto")}
            >
              {timer?.running ? <Pause size={19} aria-hidden /> : <Timer size={19} aria-hidden />}
              <span className="flex-1 text-start">{timerLabel}</span>
              <span dir="ltr" className="font-mono text-sm font-bold">
                {timer ? clockText(timer.remaining, isFa) : clockText(step.timer_min * 60, isFa)}
              </span>
            </button>
          )}
        </article>
      </div>
    </section>
  );
}

function StepNavigation({
  index,
  total,
  isFa,
  onPrevious,
  onNext,
}: {
  index: number;
  total: number;
  isFa: boolean;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const last = index >= total - 1;
  return (
    <footer className="z-10 grid shrink-0 grid-cols-2 gap-2 border-t-2 border-ink bg-surface px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:gap-3 sm:px-6">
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
        className={cn(buttonBase, "min-h-14 border-s-4 border-s-[var(--vertical-primary)] bg-ink text-cream shadow-hard-sm hover:bg-ink/90 sm:min-h-16")}
      >
        {last ? (isFa ? "پایان و نوش جان" : "Finish cooking") : (isFa ? "مرحلهٔ بعد" : "Next step")}
        {isFa ? <ChevronLeft size={19} aria-hidden /> : <ChevronRight size={19} aria-hidden />}
      </button>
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
  onAction: (id: string, action: "toggle" | "reset" | "restart") => void;
}) {
  if (!timers.length) return null;
  const nearest = timers.reduce((current, timer) => timer.remaining < current.remaining ? timer : current, timers[0]);
  const completed = timers.filter(isComplete).length;

  return (
    <section className="z-10 shrink-0 border-t border-line bg-cream">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="cook-timer-panel"
        onClick={onToggle}
        className="flex min-h-11 w-full items-center justify-between gap-3 px-4 text-start hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--vertical-primary)] sm:px-6"
      >
        <span className="flex min-w-0 items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider">
          <Timer size={16} aria-hidden />
          <span>{isFa ? "زمان‌سنج‌ها" : "Timers"}</span>
          <span className="border border-line px-1.5 py-0.5">{numberText(timers.length, isFa)}</span>
          {completed > 0 && <span className="border-s-2 border-s-[var(--vertical-primary)] ps-2 text-ink">{isFa ? "تمام‌شده: " : "Done: "}{numberText(completed, isFa)}</span>}
        </span>
        <span dir="ltr" className="shrink-0 font-mono text-sm font-bold">{clockText(nearest.remaining, isFa)}</span>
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
              <li key={timer.id} className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-4 py-2.5 sm:px-6">
                <span className="min-w-0 flex-1 truncate font-body text-sm font-semibold">{timer.label}</span>
                <span dir="ltr" aria-live={complete ? "assertive" : "off"} className={cn("font-mono text-base font-bold tabular-nums", complete && "border-s-2 border-s-[var(--vertical-primary)] ps-2 text-ink")}>
                  {clockText(timer.remaining, isFa)}
                </span>
                <button
                  type="button"
                  aria-label={toggleLabel}
                  onClick={() => onAction(timer.id, complete ? "restart" : "toggle")}
                  className={cn(buttonBase, "size-11 min-h-11 px-0 bg-surface hover:bg-surface-dim")}
                >
                  {complete ? <RotateCcw size={17} aria-hidden /> : timer.running ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />}
                </button>
                <button
                  type="button"
                  aria-label={(isFa ? "بازنشانی " : "Reset ") + timer.label}
                  onClick={() => onAction(timer.id, "reset")}
                  className={cn(buttonBase, "size-11 min-h-11 px-0 bg-surface hover:bg-surface-dim")}
                >
                  <RotateCcw size={16} aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
