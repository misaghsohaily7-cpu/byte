"use client";

/**
 * ingredient-search-picker.tsx — the shared FUZZY ingredient picker (UI1).
 *
 * One component for all six dedicated builders (bakery/pastry/cooking/health/
 * coffee/drinks): it replaces the per-builder Radix <Select> whose only
 * "search" was native type-to-navigate, with a text input driving
 * searchIngredients (bilingual exact → prefix → substring → fuzzy, capped at
 * 20, highlighted matches, matchType badges).
 *
 * Why the query state lives HERE (not in the builder): a keystroke would
 * otherwise re-render the whole formula table + live math. Keeping it local
 * confines the re-render to the dropdown.
 *
 * Behavior preserved (R2a): an EMPTY query shows the strict vertical default
 * (bakery 79, …) relevance-sorted and UNCAPPED — exactly the pre-UI1 list;
 * ALL WORLDS widens that default. A TYPED query searches every world, with
 * vertical relevance as the in-rank tiebreak (گوجه‌فرنگی is cooking+health
 * only, so finding it from a bakery builder is impossible under strict
 * scoping — see ingredient-search.ts). Create-on-type is untouched: the
 * builder's separate "…or new name (creates)" field still owns that.
 *
 * PickerResults is exported separately because the repo has no jsdom (no new
 * deps): the interaction layer can't be event-tested, so the RENDER contract
 * — <mark>, matchType badge, max-20, the bilingual no-matches state — is
 * pinned by server-rendering it directly.
 */

import { useMemo, useRef, useState } from "react";
import {Popover, PopoverContent, PopoverTrigger} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import {
  MAX_RESULTS,
  searchIngredients,
  type MatchType,
  type SearchResult,
} from "@/lib/admin/ingredient-search";
import type { PickerIngredient } from "./bread-builder";
import { useRegistryWriteAccess } from "./registry-write-access";

export const MATCHTYPE_BADGE: Record<MatchType, string> = {
  exact: "exact",
  prefix: "prefix",
  substring: "substr",
  fuzzy: "fuzzy",
  none: "",
};

interface PickerProps {
  /** the raw registry list (verticalIds → verticals is mapped in here) */
  ingredients: PickerIngredient[];
  verticalId: string;
  /** ingredient ids already used in the formula — hidden before the cap */
  excludeIds?: string[];
  /** ALL WORLDS toggle (R2a) — widens the empty-query default */
  showAllWorlds?: boolean;
  value: string;
  onValueChange: (id: string) => void;
  /** the group badge each builder computes (groupOfIngredient / type) */
  groupOf: (i: PickerIngredient) => string;
  placeholder?: string;
  ariaLabel?: string;
}

/**
 * The pure result list (server-testable): highlighted names via the escaped
 * HTML strings from the search, the group badge, the matchType badge, and
 * the vertical membership chips — the same information the old SelectItem
 * showed, plus the match quality.
 */
export function PickerResults({
  results,
  onPick,
  groupOf,
  canCreate = true,
}: {
  results: SearchResult<PickerIngredient>[];
  onPick: (id: string) => void;
  groupOf: (i: PickerIngredient) => string;
  canCreate?: boolean;
}) {
  if (results.length === 0) {
    return (
      <div className="px-2 py-2 font-mono text-[10px] leading-relaxed text-ink-soft">
        <p className="font-bold">No matches · هیچ نتیجه‌ای</p>
        <p className="mt-0.5">{canCreate ? "type a new name in the field → to create it · نام تازه‌ای را در فیلد تایپ کنید" : "Ask an administrator to add a missing ingredient · برای افزودن مادهٔ جدید با مدیر تماس بگیرید"}</p>
      </div>
    );
  }
  return (
    <ul role="listbox" className="max-h-56 overflow-auto">
      {results.map((r) => (
        <li key={r.ingredient.id} role="option" aria-selected="false">
          <button
            type="button"
            onClick={() => onPick(r.ingredient.id)}
            className="byte-dropdown-option flex w-full min-w-0 items-center gap-1.5 px-2 py-2 text-left font-mono text-[11px] focus:outline-none"
          >
            <span
              className="truncate"
              dir="ltr"
              dangerouslySetInnerHTML={{ __html: r.highlightedNameEn }}
            />{" "}
            ·{" "}
            <span
              className="truncate"
              dir="rtl"
              dangerouslySetInnerHTML={{ __html: r.highlightedNameFa }}
            />
            <span className="shrink-0 border border-line bg-cream px-1 text-[8px] font-bold uppercase opacity-70">
              {groupOf(r.ingredient)}
            </span>
            {r.matchType !== "none" && (
              <span className="shrink-0 px-1 text-[8px] font-bold lowercase tracking-wide text-ink-soft">
                {MATCHTYPE_BADGE[r.matchType]}
              </span>
            )}
            {(r.ingredient.verticalIds ?? []).slice(0, 4).map((v) => (
              <span
                key={v}
                className="shrink-0 text-[8px] uppercase tracking-wide opacity-50"
              >
                {v}
              </span>
            ))}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function IngredientSearchPicker({
  ingredients,
  verticalId,
  excludeIds,
  showAllWorlds,
  value,
  onValueChange,
  groupOf,
  placeholder = "+ pick from registry…",
  ariaLabel = "add ingredient",
}: PickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const canCreate = useRegistryWriteAccess();

  // verticalIds → verticals once, for the pure filter
  const mapped = useMemo(
    () => ingredients.map((i) => ({ ...i, verticals: i.verticalIds ?? [] })),
    [ingredients],
  );
  const results = useMemo(
    () =>
      searchIngredients(query, mapped, verticalId, {
        showAllWorlds,
        excludeIds,
      }),
    [query, mapped, verticalId, showAllWorlds, excludeIds],
  );

  const selected = mapped.find((i) => i.id === value) ?? null;
  const typed = query.trim().length > 0;

  function pick(id: string) {
    onValueChange(id);
    setQuery("");
    setOpen(false);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setTimeout(() => inputRef.current?.focus(), 0);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel}
          variant="outline"
          className="h-8 w-52 justify-start border-2 border-ink bg-cream font-mono text-[11px] shadow-hard-sm"
        >
          {selected ? (
            <span className="truncate">
              {selected.nameEn} · <span dir="rtl">{selected.nameFa}</span>
            </span>
          ) : (
            <span className="text-ink-soft">{placeholder}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-72 w-72 surface-raised p-0 font-mono"
      >
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && results.length > 0) {
              e.preventDefault();
              pick(results[0]!.ingredient.id);
            }
            if (e.key === "Escape") setOpen(false);
          }}
          placeholder="search · جستجو…"
          aria-label="search ingredients"
          className="w-full border-b-2 border-ink bg-cream px-2 py-1.5 font-mono text-[11px] outline-none"
        />
        <PickerResults results={results} onPick={pick} groupOf={groupOf} canCreate={canCreate} />
        {typed && results.length === MAX_RESULTS && (
          <p className="border-t-2 border-line px-2 py-0.5 text-[9px] uppercase tracking-wider text-ink-soft">
            first {MAX_RESULTS} matches — refine the query
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
