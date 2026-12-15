"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Sparkles, Timer, Zap } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
import { CharMeter } from "@/components/admin/field-affordances";
import { StepImagePicker } from "@/components/admin/step-image-picker";
import { StepPixelScenePicker } from "@/components/admin/step-pixel-scene-picker";
import { cn } from "@/lib/utils";
import { toNumber } from "@/lib/bread-math";
import { defaultGuidedMode } from "@/lib/cook/guided-mode";
import { inferCookPixelScene } from "@/lib/cook/pixel-scene";
import { enrichStepsForGuidedMode, inferStepModeStage, MODE_STAGE_OPTIONS } from "@/lib/cook/step-inference";
import { planStepCount, STEP_TEXT_MAX } from "@/lib/editor/step-count";
import { setStepImage } from "@/lib/editor/step-image";
import type { AdminRecipeFull } from "@/lib/repositories/recipes";

type Variation = AdminRecipeFull["variations"][number];

/**
 * STEPS WIZARD (R4b-1) — number-first: «این دستور چند مرحله دارد؟» → N
 * numbered cards (01…0N), bilingual text, optional timer_min, PRO TIP
 * toggle, up/down reorder. Incomplete steps flagged; steps ride the
 * editor autosave/explicit save (no separate endpoint).
 *
 * Rail E3 — SHRINKING the count now passes through an AlertDialog (the
 * pure decision lives in @/lib/editor/step-count, unit-tested): growing is
 * silent, shrinking reports exactly how many steps would be destroyed.
 * Step text fields carry CharMeter at the API's 4000-char boundary.
 */
export function StepsWizard({
  variations,
  selectedId,
  verticalId = "cooking",
  onSelect,
  onPatch,
}: {
  variations: Variation[];
  selectedId: string;
  verticalId?: string;
  onSelect: (id: string) => void;
  onPatch: (vid: string, patch: Partial<Variation>) => void;
}) {
  const selected = variations.find((v) => v.id === selectedId) ?? variations[0] ?? null;
  const [count, setCount] = useState<string>(selected ? String(selected.steps.length) : "0");
  /* Rail E3 — the shrink confirmation target (null = dialog closed) */
  const [pendingShrink, setPendingShrink] = useState<{ target: number; removed: number } | null>(null);

  if (!selected) {
    return (
      <div className="surface-raised p-6" dir="ltr">
        <p className="font-mono text-xs text-ink-soft">Create a variation first (BREAD BUILDER tab).</p>
      </div>
    );
  }

  /** apply a count WITHOUT asking — grow/equal path only */
  function applyStepCount(safe: number) {
    const steps = [...selected.steps];
    while (steps.length < safe) steps.push({ text_fa: "", text_en: "" });
    onPatch(selected.id, { steps: steps.slice(0, safe) });
    setCount(String(safe));
  }

  /** Rail E3 — commit an input: grow silently, shrink only after confirm */
  function setStepCount(n: number) {
    const plan = planStepCount(selected.steps.length, n);
    if (plan.kind === "confirm") {
      setCount(String(plan.target)); // the input follows the pending request
      setPendingShrink({ target: plan.target, removed: plan.removed });
      return;
    }
    applyStepCount(plan.target);
  }

  function patchStep(i: number, patch: Partial<Variation["steps"][number]>) {
    onPatch(selected.id, {
      steps: selected.steps.map((s, idx) => (idx === i ? { ...s, ...patch } : s)),
    });
  }

  /** Rail E9 Win 4 — set/clear a step image via the pure helper */
  function patchStepImage(i: number, url: string | null) {
    onPatch(selected.id, { steps: setStepImage(selected.steps, i, url) });
  }

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= selected.steps.length) return;
    const steps = [...selected.steps];
    [steps[i], steps[j]] = [steps[j], steps[i]];
    onPatch(selected.id, { steps });
  }

  const numCls = "h-9 border-2 border-border bg-cream font-mono text-sm";
  const labelCls = "font-mono text-[10px] uppercase tracking-wider text-ink-soft";
  const incomplete = (s: Variation["steps"][number]) => !s.text_fa.trim() || !s.text_en.trim();

  return (
    <div className="space-y-4" dir="ltr">
      {/* variation selector (shared with builder) */}
      <Surface variant="raised" className="flex flex-wrap items-center gap-1.5 p-3">
        <span className="mr-1 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">variation:</span>
        {variations.map((v) => (
          <Button
            key={v.id}
            type="button"
            size="xs"
            variant={v.id === selected.id ? "ink" : "outline"}
            onClick={() => {
              onSelect(v.id);
              setCount(String(v.steps.length));
            }}
            aria-pressed={v.id === selected.id}
          >
            {v.nameEn}
          </Button>
        ))}
      </Surface>

      {/* number-first prompt */}
      <div className="flex flex-wrap items-end gap-3 surface-raised p-4">
        <div className="space-y-1">
          <Label className="font-mono text-sm font-bold" dir="rtl">این دستور چند مرحله دارد؟</Label>
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-soft">
            how many steps? — sets the card count (Persian digits welcome)
          </p>
        </div>
        <Input
          inputMode="numeric"
          aria-label="number of steps"
          value={count}
          onChange={(e) => setCount(e.target.value)}
          onBlur={() => setStepCount(toNumber(count))}
          onKeyDown={(e) => {
            if (e.key === "Enter") setStepCount(toNumber(count));
          }}
          className={cn(numCls, "w-24 px-3 text-center text-lg font-bold")}
        />
        <Button
          type="button"
          size="sm"
          variant="ink"
          onClick={() => setStepCount(toNumber(count))}
        >
          set cards
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={selected.steps.length === 0}
          onClick={() => {
            const enriched = enrichStepsForGuidedMode(selected.steps, verticalId);
            onPatch(selected.id, { steps: enriched.steps });
          }}
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden />
          Auto-fill timers &amp; stages
        </Button>
        <span className="font-mono text-[10px] text-ink-soft" data-number-locale="latin">
          {selected.steps.length} card{selected.steps.length === 1 ? "" : "s"} · grows/shrinks safely
        </span>
      </div>

      {/* step cards */}
      <ol className="space-y-3">
        {selected.steps.map((s, i) => (
          <li
            key={i}
            className={cn(
              "border-2 bg-surface p-4 shadow-hard",
              incomplete(s) ? "border-mustard" : "border-border",
            )}
          >
            <div className="mb-2 flex items-center gap-2">
              <Badge variant="solidBrand" size="sm" className="h-7 w-10 justify-center font-mono text-sm" data-number-locale="latin">
                {String(i + 1).padStart(2, "0")}
              </Badge>
              {incomplete(s) && (
                <Badge variant="mustard" size="xs">
                  incomplete — FA + EN text required
                </Badge>
              )}
              <div className="ml-auto flex gap-1">
                <Button
                  type="button"
                  size="icon-xs"
                  variant="outline"
                  aria-label={`move step ${i + 1} up`}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="outline"
                  aria-label={`move step ${i + 1} down`}
                  disabled={i === selected.steps.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            <div className="grid gap-2 lg:grid-cols-2">
              <div className="space-y-1">
                <Label className={labelCls}>متن مرحله (FA) *</Label>
                <Textarea
                  dir="rtl"
                  value={s.text_fa}
                  maxLength={STEP_TEXT_MAX}
                  onChange={(e) => patchStep(i, { text_fa: e.target.value })}
                  className="min-h-[80px] border-2 border-border bg-cream text-right text-sm"
                />
                <CharMeter value={s.text_fa} max={STEP_TEXT_MAX} />
              </div>
              <div className="space-y-1">
                <Label className={labelCls}>Step text (EN)</Label>
                <Textarea
                  value={s.text_en}
                  maxLength={STEP_TEXT_MAX}
                  onChange={(e) => patchStep(i, { text_en: e.target.value })}
                  className="min-h-[80px] border-2 border-border bg-cream text-sm"
                />
                <CharMeter value={s.text_en} max={STEP_TEXT_MAX} />
              </div>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex flex-col gap-1 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                <span>Guided mode stage</span>
                <Select
                  value={s.mode_stage ?? "__none__"}
                  onValueChange={(v) => patchStep(i, { mode_stage: (v === "__none__" ? undefined : v) as typeof s.mode_stage })}
                >
                  <SelectTrigger aria-label={`guided mode stage for step ${i + 1}`} className="h-9 w-full font-mono text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="font-mono text-xs">
                    <SelectItem value="__none__">No specialized stage</SelectItem>
                    {MODE_STAGE_OPTIONS.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <StepPixelScenePicker
                value={s.pixel_scene}
                inferredScene={inferCookPixelScene(
                  s,
                  defaultGuidedMode(verticalId),
                  s.mode_stage ?? inferStepModeStage(s, defaultGuidedMode(verticalId), i, selected.steps.length),
                )}
                stepNumber={i + 1}
                onChange={(pixel_scene) => patchStep(i, { pixel_scene })}
              />
              <label className="flex flex-col gap-1 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                Precise timer (seconds)
                <Input
                  inputMode="numeric"
                  min={1}
                  max={86400}
                  aria-label={`duration seconds for step ${i + 1}`}
                  value={String(s.duration_seconds ?? "")}
                  onChange={(e) => {
                    const value = e.target.value.trim() ? Math.floor(toNumber(e.target.value)) : undefined;
                    patchStep(i, { duration_seconds: value && value > 0 ? value : undefined });
                  }}
                  className={cn(numCls, "w-full px-2 text-right")}
                />
              </label>
              <label className="flex flex-col gap-1 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                Brew water added (g)
                <Input
                  inputMode="decimal"
                  min={0}
                  max={200000}
                  aria-label={`water added grams for step ${i + 1}`}
                  value={String(s.water_add_g ?? "")}
                  onChange={(e) => patchStep(i, { water_add_g: e.target.value.trim() ? toNumber(e.target.value) : undefined })}
                  className={cn(numCls, "w-full px-2 text-right")}
                />
              </label>
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                  <Timer className="h-3.5 w-3.5" aria-hidden /> timer (min)
                  <Input
                    inputMode="numeric"
                    aria-label={`timer minutes for step ${i + 1}`}
                    value={String(s.timer_min ?? "")}
                    onChange={(e) => patchStep(i, { timer_min: toNumber(e.target.value) || undefined })}
                    className={cn(numCls, "w-20 px-2 text-right")}
                  />
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider">
                  <Zap className="h-3.5 w-3.5 text-mustard" aria-hidden />
                  <span>PRO TIP</span>
                  <Switch size="sm" checked={!!s.is_pro_tip} onCheckedChange={(c) => patchStep(i, { is_pro_tip: c })} />
                </label>
                <Select value={s.access_level ?? (s.is_pro_tip ? "club" : "public")} onValueChange={(value: "public" | "club" | "pro") => patchStep(i, { access_level: value, is_pro_tip: value === "club" })}>
                  <SelectTrigger className="h-8 w-36 border-2 border-border bg-cream text-[10px]" dir="rtl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="public">عمومی</SelectItem>
                    <SelectItem value="club">بایت‌کلاب</SelectItem>
                    <SelectItem value="pro">بایت حرفه‌ای</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-start gap-4">
              {/* Rail E9 Win 4 — optional per-step photo (existing media library) */}
              <div className="ms-auto">
                <StepImagePicker
                  value={s.image ?? null}
                  onChange={(url) => patchStepImage(i, url)}
                  onRemove={() => patchStepImage(i, null)}
                />
              </div>
            </div>
          </li>
        ))}
        {selected.steps.length === 0 && (
          <li className="border-2 border-dashed border-line bg-surface p-6 text-center shadow-hard">
            <p className="font-mono text-xs text-ink-soft">
              no steps yet — set the count above (e.g. ۵)
            </p>
          </li>
        )}
      </ol>

      {/* Rail E3 — the shrink guard: steps beyond the target are destroyed,
          so the reduction only lands after an explicit confirmation. */}
      <AlertDialog
        open={!!pendingShrink}
        onOpenChange={(open) => {
          if (!open) {
            setPendingShrink(null);
            setCount(String(selected.steps.length)); // input returns to the real count
          }
        }}
      >
        <AlertDialogContent className="max-w-sm surface-raised" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">
              Reduce step count? <span dir="rtl">کاهش مراحل</span>
            </AlertDialogTitle>
            <AlertDialogDescription className="font-mono text-xs leading-relaxed text-ink-soft">
              You are about to remove <strong className="text-ink">{pendingShrink?.removed} step{(pendingShrink?.removed ?? 0) === 1 ? "" : "s"}</strong> from
              «{selected.nameEn}». The step text beyond card {pendingShrink?.target} is destroyed and cannot be undone. Continue?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="surface-raised-sm font-mono text-xs font-bold uppercase">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (pendingShrink) applyStepCount(pendingShrink.target);
                setPendingShrink(null);
              }}
              className="border-2 border-border bg-brand font-mono text-xs font-bold uppercase text-surface shadow-hard-sm hover:bg-brand-deep"
            >
              Remove steps
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
