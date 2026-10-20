"use client";

/**
 * bulk-bar.tsx — UI4 component (split from ingredients-client.tsx, Rail 10):
 * the BULK EDIT bar. Presentational; selection + state live in the parent.
 * Shown when ≥1 registry row is selected. The conservative write policy is
 * printed on the bar itself: worlds are ADDED, groups only FILL blanks
 * (overwrite is an explicit checkbox), tags only APPEND.
 */
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { isBulkOpEmpty } from "@/lib/admin/bulk-edit";
import { cn } from "@/lib/utils";

import type { BulkBarDraft, TagOpt, VerticalOpt } from "./ingredient-shared";

export function BulkBar({
  count,
  verticals,
  draft,
  vocab,
  tagOptions,
  busy,
  onToggleVertical,
  onSetGroup,
  onToggleTag,
  onToggleOverwrite,
  onApply,
  onClear,
}: {
  count: number;
  verticals: VerticalOpt[];
  draft: BulkBarDraft;
  /** world → its builder-group palette (only worlds that have one) */
  vocab: Record<string, string[]>;
  tagOptions: TagOpt[];
  busy: boolean;
  onToggleVertical: (id: string) => void;
  onSetGroup: (verticalId: string, group: string) => void;
  onToggleTag: (slug: string) => void;
  onToggleOverwrite: () => void;
  onApply: () => void;
  onClear: () => void;
}) {
  const empty = isBulkOpEmpty(draft);
  return (
    <div className="border-2 border-brand-deep bg-surface shadow-hard" aria-label="Bulk edit">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b-2 border-brand-deep bg-brand/10 px-3 py-1.5">
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
          {count} selected · <span dir="rtl">انتخاب‌شده</span>
        </span>
        <span className="font-mono text-[9px] uppercase tracking-wider text-ink-soft">
          add worlds · fill groups (overwrite opt-in) · append tags
        </span>
      </div>
      <div className="space-y-2 p-3">
        <div className="flex flex-wrap items-center gap-1">
          <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">add world:</span>
          {verticals.map((v) => {
            const on = draft.verticalIds.includes(v.id);
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={on}
                onClick={() => onToggleVertical(v.id)}
                className={cn(
                  "pressable-sm min-h-[26px] border-2 px-1.5 font-mono text-[9px] font-bold uppercase tracking-wider",
                  on ? "border-ink bg-ink text-cream" : "border-line bg-surface text-ink-soft hover:border-ink hover:text-ink",
                )}
              >
                {v.id} · <span dir="rtl">{v.nameFa}</span>
              </button>
            );
          })}
        </div>

        {Object.keys(vocab).length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">set group:</span>
            {Object.entries(vocab).map(([vid, tokens]) => (
              <span key={vid} className="flex items-center gap-1">
                <span className="font-mono text-[9px] uppercase tracking-wider text-ink-soft/70">{vid}</span>
                <Select value={draft.groups[vid] ?? ""} onValueChange={(g) => onSetGroup(vid, g)}>
                  <SelectTrigger aria-label={`group for ${vid}`} className="h-8 w-36 border-2 border-ink bg-cream font-mono text-[10px] uppercase">
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent className="border-2 border-ink font-mono text-xs">
                    {tokens.map((t) => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </span>
            ))}
          </div>
        )}

        {tagOptions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">add tag:</span>
            {tagOptions.map((t) => {
              const on = draft.tagSlugs.includes(t.slug);
              return (
                <button
                  key={t.slug}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onToggleTag(t.slug)}
                  title={`${t.group ?? ""} — ${t.nameFa}`}
                  className={cn(
                    "pressable-sm min-h-[24px] border-2 px-1.5 font-mono text-[9px] font-bold uppercase tracking-wider",
                    on ? "border-brand-deep bg-brand-deep text-cream" : "border-line bg-surface text-ink-soft hover:border-ink hover:text-ink",
                  )}
                >
                  {t.slug}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t-2 border-line pt-2">
          <label className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
            <input
              type="checkbox"
              checked={draft.overwrite}
              onChange={onToggleOverwrite}
              className="h-4 w-4 accent-[var(--color-brand)]"
            />
            overwrite existing groups
          </label>
          <Button
            type="button"
            onClick={onApply}
            disabled={empty || busy}
            className="min-h-[32px] border-2 border-ink bg-brand-deep font-mono text-[10px] font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep disabled:opacity-50"
          >
            Apply to {count}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={onClear}
            className="min-h-[32px] border-2 border-ink bg-surface font-mono text-[10px] font-bold uppercase tracking-widest"
          >
            Clear
          </Button>
        </div>
      </div>
    </div>
  );
}
