"use client";

import { useMemo, useState } from "react";
import { RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import type { Difficulty, RecipeFamily, Vertical } from "@/data/types";
import { matchesRecipeFilters } from "@/lib/public-content-filters";
import { cn } from "@/lib/utils";

export interface QuickFinderValues {
  time: "" | "30" | "60";
  vertical: string;
  difficulty: "" | Difficulty;
}

export interface RecipeQuickFinderProps {
  recipes: readonly RecipeFamily[];
  verticals: readonly Vertical[];
  isFa: boolean;
  initialVertical?: string;
  initialTime?: "" | "30" | "60";
  initialDifficulty?: "" | Difficulty;
  onApply: (values: QuickFinderValues) => void;
}

/**
 * Compact 3-question "What should I cook right now?" matcher that computes
 * live match counts and routes directly into #catalog-results.
 */
export function RecipeQuickFinder({
  recipes,
  verticals,
  isFa,
  initialVertical = "",
  initialTime = "",
  initialDifficulty = "",
  onApply,
}: RecipeQuickFinderProps) {
  const [time, setTime] = useState<"" | "30" | "60">(initialTime);
  const [vertical, setVertical] = useState<string>(initialVertical);
  const [difficulty, setDifficulty] = useState<"" | Difficulty>(initialDifficulty);

  const emptyTags = useMemo(() => new Map(), []);
  const emptyIngredients = useMemo(() => new Map(), []);

  const matchCount = useMemo(() => {
    const maxActiveMinutes = time === "30" ? 30 : time === "60" ? 60 : undefined;
    return recipes.filter((recipe) =>
      matchesRecipeFilters(
        recipe,
        {
          vertical,
          difficulty,
          maxActiveMinutes,
        },
        emptyIngredients,
        emptyTags,
      ),
    ).length;
  }, [recipes, time, vertical, difficulty, emptyIngredients, emptyTags]);

  const hasChoice = Boolean(time || vertical || difficulty);

  function resetAll() {
    setTime("");
    setVertical("");
    setDifficulty("");
  }

  return (
    <Surface variant="raised-sm" className="bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-brand-deep" aria-hidden />
          <h2 className="font-display text-base font-bold sm:text-lg">
            {isFa ? "الان چی بپزم؟" : "What should I cook now?"}
          </h2>
        </div>
        <span className="font-mono text-xs font-bold text-ink-soft" dir="ltr">
          {matchCount.toLocaleString(isFa ? "fa-IR" : "en-US")}{" "}
          {isFa ? "دستور متناسب" : "matches"}
        </span>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-ink-soft">
            {isFa ? "۱. چقدر زمان دارید؟" : "1. How much time?"}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: "30", fa: "تا ۳۰ دقیقه", en: "≤ 30 min" },
                { key: "60", fa: "تا ۱ ساعت", en: "≤ 1 hr" },
                { key: "", fa: "فرقی ندارد", en: "Any" },
              ] as const
            ).map((opt) => {
              const active = time === opt.key;
              return (
                <Button
                  key={opt.key || "any-time"}
                  type="button"
                  size="sm"
                  variant={active ? "mustard" : "outline"}
                  aria-pressed={active}
                  onClick={() => setTime(opt.key)}
                  className={cn("h-8 px-2.5 text-xs", active && "shadow-none")}
                >
                  {isFa ? opt.fa : opt.en}
                </Button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-ink-soft">
            {isFa ? "۲. کدام بخش؟" : "2. Which world?"}
          </p>
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={vertical === "" ? "mustard" : "outline"}
              aria-pressed={vertical === ""}
              onClick={() => setVertical("")}
              className={cn("h-8 px-2.5 text-xs", vertical === "" && "shadow-none")}
            >
              {isFa ? "همه" : "All"}
            </Button>
            {verticals.map((v) => {
              const active = vertical === v.id;
              return (
                <Button
                  key={v.id}
                  type="button"
                  size="sm"
                  variant={active ? "mustard" : "outline"}
                  aria-pressed={active}
                  onClick={() => setVertical(active ? "" : v.id)}
                  className={cn("h-8 px-2.5 text-xs", active && "shadow-none")}
                >
                  {isFa ? v.name_fa : v.name_en}
                </Button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-ink-soft">
            {isFa ? "۳. سطح سختی؟" : "3. Difficulty?"}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: "", fa: "همه", en: "Any" },
                { key: "easy", fa: "آسان", en: "Easy" },
                { key: "medium", fa: "متوسط", en: "Medium" },
                { key: "advanced", fa: "پیشرفته", en: "Advanced" },
              ] as const
            ).map((opt) => {
              const active = difficulty === opt.key;
              return (
                <Button
                  key={opt.key || "any-diff"}
                  type="button"
                  size="sm"
                  variant={active ? "mustard" : "outline"}
                  aria-pressed={active}
                  onClick={() => setDifficulty(opt.key)}
                  className={cn("h-8 px-2.5 text-xs", active && "shadow-none")}
                >
                  {isFa ? opt.fa : opt.en}
                </Button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
        {hasChoice && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={resetAll}
            className="h-9 gap-1 text-xs text-ink-soft"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            {isFa ? "پاک‌کردن" : "Reset"}
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="ink"
          onClick={() => onApply({ time, vertical, difficulty })}
          className="h-9 px-4 text-xs font-bold"
        >
          {isFa
            ? `نمایش ${matchCount.toLocaleString("fa-IR")} دستور`
            : `Show ${matchCount} recipes`}
        </Button>
      </div>
    </Surface>
  );
}
