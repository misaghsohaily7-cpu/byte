"use client";

import { useMemo, useState } from "react";
import { Plus, Search, X } from "lucide-react";

import { searchIngredients } from "@/lib/admin/ingredient-search";
import {
  addIngredient,
  removeIngredient,
  updateIngredient,
  WIZARD_UNITS,
  type WizardState,
} from "@/lib/creator-wizard";
import { Input } from "@/components/ui/input";

type SearchIngredient = { id: string; nameFa: string; nameEn: string; verticals: string[] };

/**
 * StepIngredients (I5) — tap-to-add from the registry (fuzzy search) + a
 * plain amount/unit editor. NO baker's %, NO hydration, NO formula builder.
 */
export function StepIngredients({
  state,
  setState,
  ingredients,
  vertical,
}: {
  state: WizardState;
  setState: React.Dispatch<React.SetStateAction<WizardState>>;
  ingredients: SearchIngredient[];
  vertical: string;
}) {
  const [query, setQuery] = useState("");

  const byId = useMemo(() => new Map(ingredients.map((i) => [i.id, i])), [ingredients]);

  const results = useMemo(() => {
    if (!query.trim()) return [];
    return searchIngredients(query, ingredients, vertical, {
      excludeIds: state.ingredients.map((i) => i.ingredientId),
      showAllWorlds: true,
    }).slice(0, 8);
  }, [query, ingredients, vertical, state.ingredients]);

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          Search for an ingredient
        </p>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="flour, sugar, آرد…"
            aria-label="Search ingredients"
            className="h-12 border-2 border-ink bg-cream pl-9 text-base shadow-hard-sm"
          />
        </div>

        {results.length > 0 && (
          <ul className="divide-y-2 divide-line surface-raised-sm">
            {results.map((r) => (
              <li key={r.ingredient.id}>
                <button
                  type="button"
                  onClick={() => {
                    setState((s) => addIngredient(s, { ingredientId: r.ingredient.id, amount: 100, unit: "g" }));
                    setQuery("");
                  }}
                  className="flex min-h-[48px] w-full items-center gap-2 px-3 text-start hover:bg-[var(--vertical-muted)]"
                >
                  <Plus className="h-4 w-4 shrink-0" aria-hidden />
                  <span dir="rtl" className="min-w-0 flex-1 truncate text-sm font-semibold">
                    {r.ingredient.nameFa}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-ink-soft">{r.ingredient.nameEn}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-2">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          Your ingredients ({state.ingredients.length})
        </p>
        {state.ingredients.length === 0 ? (
          <p className="border-2 border-dashed border-line bg-surface-dim p-4 text-center font-mono text-xs text-ink-soft">
            Add at least 2 ingredients.
          </p>
        ) : (
          <ul className="space-y-2">
            {state.ingredients.map((ing, i) => {
              const info = byId.get(ing.ingredientId);
              return (
                <li
                  key={`${ing.ingredientId}-${i}`}
                  className="flex flex-wrap items-center gap-2 surface-raised-sm p-2"
                >
                  <span dir="rtl" className="min-w-0 flex-1 truncate text-sm font-semibold">
                    {info?.nameFa ?? info?.nameEn ?? ing.ingredientId}
                  </span>
                  <Input
                    inputMode="decimal"
                    aria-label={`amount for ${info?.nameEn ?? ing.ingredientId}`}
                    value={String(ing.amount)}
                    onChange={(e) =>
                      setState((s) => updateIngredient(s, i, { amount: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 }))
                    }
                    className="h-11 w-20 border-2 border-ink bg-cream text-right font-mono text-sm"
                  />
                  <select
                    aria-label={`unit for ${info?.nameEn ?? ing.ingredientId}`}
                    value={ing.unit}
                    onChange={(e) => setState((s) => updateIngredient(s, i, { unit: e.target.value }))}
                    className="h-11 border-2 border-ink bg-cream px-2 font-mono text-sm"
                  >
                    {WIZARD_UNITS.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label={`remove ${info?.nameEn ?? ing.ingredientId}`}
                    onClick={() => setState((s) => removeIngredient(s, i))}
                    className="pressable-sm flex h-11 w-11 shrink-0 items-center justify-center border-2 border-ink bg-cream text-brand-deep transition-colors hover:bg-brand/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
