"use client";

/**
 * cook-screen.tsx (CM1) — fullscreen, vertical-agnostic, glove-friendly Cook
 * Mode. Three phases: PREP (mode-aware scaler + checklist), STEPS (one at a
 * time, concurrent timers, tap zones) and DONE (نوش جان).
 *
 * NO feature here is bread-specific: the scaler reads the recipe's own
 * measure_mode; steps/timers/checklist/wake-lock behave identically for a
 * soup, a cake, a cold brew or a loaf. NO PRO TIPS (v1 scope lock).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Minus,
  Pause,
  Play,
  Plus,
  Share2,
  Timer,
  X,
} from "lucide-react";

import { getIngredient, type RecipeFamily } from "@/data/client";
import { useLanguage } from "@/context/language-context";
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
  startedTimers,
  type CookTimer,
} from "@/lib/cook/cook-timer";
import { stepKeyIntent } from "@/lib/cook/tap-zone";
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

const STEP_TIMER_STEP = 60; // seconds per tick of the stepper
const num = (n: number, fa: boolean) => (fa ? toPersianDigits(String(n)) : String(n));

export function CookScreen({ recipe, variation }: { recipe: RecipeFamily; variation: Variation }) {
  const { isFa } = useLanguage();
  const { toast } = useToast();
  const router = useRouter();

  const [phase, setPhase] = useState<"prep" | "cook" | "done">("prep");
  const [stepIndex, setStepIndex] = useState(0);
  const [exitOpen, setExitOpen] = useState(false);
  const [wake, setWake] = useState(false);
  const wakeRef = useRef<WakeLockSentinelLike>(null);

  const formula: CookFormula = useMemo(
    () => ({
      measureMode: variation.measure_mode ?? "standard",
      servings: recipe.servings,
      targetPieces: variation.formula.target.pieces,
      targetWeightPerPieceG: variation.formula.target.weight_per_piece_g,
      rows: variation.formula.items.map((i) => ({
        ingredient: i.ingredient,
        amount: i.bakers_pct,
        unit: i.unit,
        isFlour: i.is_flour,
        isWater: i.is_water,
      })),
    }),
    [recipe.servings, variation],
  );

  const hasRows = hasFormula(formula);
  const [target, setTarget] = useState<ScaleTarget>({
    servings: recipe.servings && recipe.servings > 0 ? recipe.servings : 1,
    pieces: formula.targetPieces || 1,
    weightPerPieceG: formula.targetWeightPerPieceG || 500,
    cups: 1,
  });
  const [checked, setChecked] = useState<Set<number>>(new Set());

  const scaled = useMemo(() => scaleIngredients(formula, target), [formula, target]);

  const steps = variation.steps;
  const step = steps[stepIndex];

  /* ── timers ── */
  const [timers, setTimers] = useState<CookTimer[]>([]);
  const running = timers.some((t) => t.running);
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setTimers((prev) => {
        let list = prev;
        for (const t of prev) if (t.running && !isComplete(t)) list = reduceTimers(list, { type: "tick", id: t.id });
        return list;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const startStepTimer = useCallback(
    (index: number, minutes: number) => {
      setTimers((prev) => {
        const id = `step-${index}`;
        if (prev.some((t) => t.id === id)) return reduceTimers(prev, { type: "start", id });
        return [...prev, { ...createTimer(id, `${isFa ? "مرحله" : "Step"} ${index + 1}`, minutes * 60), running: true }];
      });
    },
    [isFa],
  );

  /* completion alerts (vibrate + beep + title flash) */
  const prevComplete = useRef(0);
  useEffect(() => {
    const done = timers.filter(isComplete).length;
    if (done > prevComplete.current) {
      try {
        (navigator as Navigator & { vibrate?: (p: number[]) => boolean }).vibrate?.([180, 80, 180]);
      } catch {
        /* unsupported */
      }
      try {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctx) {
          const ac = new Ctx();
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          osc.connect(gain);
          gain.connect(ac.destination);
          osc.frequency.value = 880;
          gain.gain.value = 0.05;
          osc.start();
          osc.stop(ac.currentTime + 0.25);
        }
      } catch {
        /* audio blocked */
      }
      const original = document.title;
      document.title = "⏰ BYTE";
      window.setTimeout(() => {
        document.title = original;
      }, 3000);
    }
    prevComplete.current = done;
  }, [timers]);

  /* ── wake lock ── */
  const acquire = useCallback(async () => {
    if (!wakeLockSupported(navigator)) return;
    wakeRef.current = await acquireWakeLock(navigator);
    setWake(!!wakeRef.current);
  }, []);
  useEffect(() => {
    if (phase !== "cook") return;
    void acquire();
    const onVis = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      void releaseWakeLock(wakeRef.current);
    };
  }, [phase, acquire]);

  const goNext = useCallback(() => {
    if (stepIndex >= steps.length - 1) setPhase("done");
    else setStepIndex((i) => i + 1);
  }, [stepIndex, steps.length]);

  /* ── keyboard (RTL: left=next, right=prev) ── */
  useEffect(() => {
    if (phase !== "cook") return;
    const onKey = (e: KeyboardEvent) => {
      const intent = stepKeyIntent(e.key);
      if (!intent) return;
      e.preventDefault();
      if (intent === "exit") setExitOpen(true);
      else if (intent === "next") goNext();
      else setStepIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, goNext]);

  function toggleCheck(i: number) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  }

  function exit() {
    setExitOpen(false);
    router.push(`/recipes/${recipe.slug}`);
  }

  const share = async () => {
    const url = `${window.location.origin}/recipes/${recipe.slug}`;
    try {
      if (navigator.share) await navigator.share({ title: isFa ? recipe.title_fa : recipe.title_en, url });
      else {
        await navigator.clipboard.writeText(url);
        toast({ title: isFa ? "لینک کپی شد" : "Link copied" });
      }
    } catch {
      /* user cancelled */
    }
  };

  const bar = startedTimers(timers);

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-cream text-ink" dir="rtl">
      {/* header */}
      <header className="flex items-center justify-between gap-2 border-b-2 border-ink bg-ink px-4 py-3 text-cream">
        <p className="min-w-0 truncate font-mono text-xs font-bold uppercase tracking-widest">
          COOK.MODE <span className="text-cream/50">{"//"}</span>{" "}
          <span className="font-body">{isFa ? recipe.title_fa : recipe.title_en}</span>
        </p>
        {wake && (
          <span className="shrink-0 border-2 border-cream/60 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-widest text-[var(--vertical-on-dark,var(--vertical-primary))]">
            🔆 {isFa ? "صفحه روشن" : "screen on"}
          </span>
        )}
        <button
          type="button"
          onClick={() => setExitOpen(true)}
          aria-label={isFa ? "خروج از حالت آشپزی" : "Exit cook mode"}
          className="shrink-0 border-2 border-cream/60 p-1.5"
        >
          <X size={16} aria-hidden />
        </button>
      </header>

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
          onStart={() => setPhase("cook")}
        />
      )}

      {phase === "cook" && step && (
        <section className="relative flex flex-1 flex-col">
          {/* progress */}
          <div className="border-b-2 border-ink px-4 py-3">
            <div className="h-2 w-full border border-ink bg-surface-dim">
              <div
                className="h-full bg-[var(--vertical-primary)]"
                style={{ width: `${((stepIndex + 1) / steps.length) * 100}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-ink-soft">
              <span>{isFa ? "مرحله" : "STEP"} {num(stepIndex + 1, isFa)}</span>
              <span dir="ltr">{num(stepIndex + 1, isFa)}/{num(steps.length, isFa)}</span>
            </div>
          </div>

          {/* tap zones (behind content) */}
          <div className="pointer-events-none absolute inset-0 z-0 flex" aria-hidden>
            <button
              type="button"
              tabIndex={-1}
              onClick={() => goNext()}
              className="pointer-events-auto h-full w-1/2"
              aria-label={isFa ? "بعدی" : "Next"}
            />
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className="pointer-events-auto h-full w-1/2"
              aria-label={isFa ? "قبلی" : "Previous"}
            />
          </div>

          {/* step card */}
          <div className="relative z-10 flex flex-1 flex-col gap-4 px-4 py-6">
            <p aria-live="polite" className="sr-only">
              {isFa ? `مرحله ${toPersianDigits(String(stepIndex + 1))} از ${toPersianDigits(String(steps.length))}` : `Step ${stepIndex + 1} of ${steps.length}`}
            </p>
            <p dir="auto" className="cook-text max-w-[70ch]">
              {isFa ? step.text_fa : step.text_en}
            </p>
            {step.image && (
              <img src={step.image} alt="" className="max-h-64 w-full max-w-md border-2 border-ink object-cover" />
            )}
            {typeof step.timer_min === "number" && step.timer_min > 0 && (
              <button
                type="button"
                onClick={() => startStepTimer(stepIndex, step.timer_min as number)}
                className="flex w-fit items-center gap-2 border-2 border-ink bg-[var(--vertical-primary)] px-4 py-3 font-mono text-sm font-bold text-[var(--vertical-text)] shadow-hard-sm"
              >
                <Timer size={18} aria-hidden />
                {formatClock(step.timer_min * 60)} · {isFa ? "شروع" : "start"}
              </button>
            )}
          </div>

          {/* prev / next */}
          <div className="grid grid-cols-2 border-t-2 border-ink">
            <button
              type="button"
              disabled={stepIndex === 0}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className="flex h-16 items-center justify-center gap-2 border-e-2 border-ink font-mono text-sm font-bold uppercase tracking-widest disabled:opacity-40"
            >
              <ChevronRight size={20} aria-hidden /> {isFa ? "قبلی" : "Prev"}
            </button>
            <button
              type="button"
              onClick={() => goNext()}
              className="flex h-16 items-center justify-center gap-2 bg-[var(--vertical-primary)] font-mono text-sm font-bold uppercase tracking-widest text-[var(--vertical-text)]"
            >
              {isFa ? "بعدی" : "Next"} <ChevronLeft size={20} aria-hidden />
            </button>
          </div>
        </section>
      )}

      {phase === "done" && (
        <section className="flex flex-1 flex-col items-center justify-center gap-5 px-6 py-16 text-center">
          <p className="text-5xl" aria-hidden>🎉</p>
          <h1 className="font-display text-3xl font-bold">{isFa ? "نوش جان!" : "Enjoy your meal!"}</h1>
          <p dir="rtl" className="font-body text-lg text-ink-soft">{isFa ? recipe.title_fa : recipe.title_en}</p>
          {recipe.author && (
            <p className="font-mono text-xs text-ink-soft">
              {isFa ? "اثر" : "by"} {recipe.author.name}
            </p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link
              href={`/recipes/${recipe.slug}`}
              className="flex min-h-[48px] items-center justify-center border-2 border-ink bg-ink px-5 font-mono text-xs font-bold uppercase tracking-widest text-cream"
            >
              {isFa ? "بازگشت به دستور" : "Back to recipe"}
            </Link>
            <button
              type="button"
              onClick={share}
              className="flex min-h-[48px] items-center justify-center gap-2 border-2 border-ink bg-surface px-5 font-mono text-xs font-bold uppercase tracking-widest"
            >
              <Share2 size={16} aria-hidden /> {isFa ? "اشتراک لینک" : "Share"}
            </button>
          </div>
        </section>
      )}

      {/* sticky timer mini-bar */}
      {bar.length > 0 && (
        <div className="sticky bottom-0 z-20 border-t-2 border-ink bg-ink text-cream">
          <ul className="flex flex-wrap gap-2 p-2">
            {bar.map((t) => (
              <li
                key={t.id}
                className={cn(
                  "flex items-center gap-2 border-2 px-2 py-1 font-mono text-xs",
                  isComplete(t) ? "border-mustard bg-mustard text-ink" : "border-cream/60",
                )}
              >
                <span className="max-w-[10ch] truncate text-[10px] uppercase tracking-widest">{t.label}</span>
                <span dir="ltr" className="font-bold">{formatClock(t.remaining)}</span>
                <button
                  type="button"
                  aria-label={t.running ? "pause" : "resume"}
                  onClick={() => setTimers((prev) => reduceTimers(prev, { type: t.running ? "pause" : "start", id: t.id }))}
                  className="border border-current p-0.5"
                >
                  {t.running ? <Pause size={12} aria-hidden /> : <Play size={12} aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* exit confirm */}
      <AlertDialog open={exitOpen} onOpenChange={setExitOpen}>
        <AlertDialogContent className="max-w-sm border-2 border-ink bg-surface shadow-hard" dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-lg font-bold">
              {isFa ? "از حالت آشپزی خارج می‌شوید؟" : "Leave cook mode?"}
            </AlertDialogTitle>
            <AlertDialogDescription className="font-body text-sm text-ink-soft">
              {isFa ? "تایمرها متوقف می‌شوند." : "Timers will stop."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs uppercase">
              {isFa ? "ادامه بده" : "Stay"}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                exit();
              }}
              className="border-2 border-ink bg-brand font-mono text-xs uppercase text-surface"
            >
              {isFa ? "خروج" : "Exit"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Stepper({
  label,
  value,
  onChange,
  min = 1,
  max = 99,
  display,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  display?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        aria-label={`decrease ${label}`}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        className="flex h-11 w-11 items-center justify-center border-2 border-ink bg-surface disabled:opacity-40"
      >
        <Minus size={18} aria-hidden />
      </button>
      <span dir="ltr" className="min-w-[3ch] text-center font-mono text-2xl font-bold">{display ?? value}</span>
      <button
        type="button"
        aria-label={`increase ${label}`}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        className="flex h-11 w-11 items-center justify-center border-2 border-ink bg-surface disabled:opacity-40"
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
}: {
  isFa: boolean;
  mode: CookFormula["measureMode"];
  hasRows: boolean;
  target: ScaleTarget;
  setTarget: (u: (t: ScaleTarget) => ScaleTarget) => void;
  scaled: ReturnType<typeof scaleIngredients>;
  checked: Set<number>;
  onToggle: (i: number) => void;
  onStart: () => void;
}) {
  return (
    <section className="flex flex-1 flex-col gap-5 px-4 py-6">
      <div className="space-y-3 border-2 border-ink bg-surface p-4 shadow-hard">
        {!hasRows ? (
          <p className="font-body text-sm text-ink-soft">
            {isFa ? "این دستور مقدارهای عددی ندارد — فقط چک‌لیست." : "No numeric formula — checklist only."}
          </p>
        ) : mode === "bakers" ? (
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <p className="mb-1 font-mono text-[10px] uppercase tracking-widest text-ink-soft">{isFa ? "تعداد" : "pieces"}</p>
              <Stepper label="pieces" value={target.pieces ?? 1} onChange={(n) => setTarget((t) => ({ ...t, pieces: n }))} max={40} />
            </div>
            <div>
              <p className="mb-1 font-mono text-[10px] uppercase tracking-widest text-ink-soft">{isFa ? "وزن هر عدد (g)" : "g / piece"}</p>
              <Stepper
                label="weight"
                value={target.weightPerPieceG ?? 500}
                onChange={(n) => setTarget((t) => ({ ...t, weightPerPieceG: n }))}
                min={50}
                max={2000}
                display={`${target.weightPerPieceG ?? 500}`}
              />
            </div>
          </div>
        ) : mode === "ratio" ? (
          <div>
            <p className="mb-1 font-mono text-[10px] uppercase tracking-widest text-ink-soft">{isFa ? "پیمانه" : "cups"}</p>
            <Stepper label="cups" value={target.cups ?? 1} onChange={(n) => setTarget((t) => ({ ...t, cups: n }))} max={12} />
          </div>
        ) : (
          <div>
            <p className="mb-1 font-mono text-[10px] uppercase tracking-widest text-ink-soft">{isFa ? "برای چند نفر؟" : "servings"}</p>
            <Stepper label="servings" value={target.servings ?? 1} onChange={(n) => setTarget((t) => ({ ...t, servings: n }))} max={12} />
          </div>
        )}
      </div>

      <ul className="space-y-1.5">
        {scaled.length === 0 ? (
          <li className="border-2 border-dashed border-line bg-surface-dim p-4 text-center font-body text-sm text-ink-soft">
            {isFa ? "موادی برای نمایش نیست." : "No ingredients to show."}
          </li>
        ) : (
          scaled.map((r, i) => {
            const ing = getIngredient(r.ingredient);
            const name = ing ? (isFa ? ing.name_fa : ing.name_en) : r.ingredient;
            const on = checked.has(i);
            return (
              <li key={`${r.ingredient}-${i}`}>
                <button
                  type="button"
                  onClick={() => onToggle(i)}
                  aria-pressed={on}
                  className={cn(
                    "flex min-h-[48px] w-full items-center gap-3 border-2 border-ink px-3 py-2 text-start",
                    on ? "bg-[var(--vertical-primary)]/15" : "bg-surface",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "flex h-6 w-6 shrink-0 items-center justify-center border-2 border-ink",
                      on ? "bg-[var(--vertical-primary)]" : "bg-cream",
                    )}
                  >
                    {on && <Check size={14} aria-hidden />}
                  </span>
                  <span dir="auto" className="min-w-0 flex-1 font-body text-base">{name}</span>
                  <span dir="ltr" className="shrink-0 font-mono text-sm font-bold text-ink-soft">
                    {formatAmount(r.scaled)} {r.displayUnit}
                  </span>
                </button>
              </li>
            );
          })
        )}
      </ul>

      <button
        type="button"
        onClick={onStart}
        className="flex min-h-[56px] items-center justify-center gap-2 border-2 border-ink bg-[var(--vertical-primary)] font-mono text-sm font-bold uppercase tracking-widest text-[var(--vertical-text)] shadow-hard"
      >
        <Play size={18} aria-hidden /> {isFa ? "شروع پخت" : "Start cooking"}
      </button>
    </section>
  );
}

