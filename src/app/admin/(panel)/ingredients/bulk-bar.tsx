"use client";

/**
 * bulk-bar.tsx — UI4 component (split from ingredients-client.tsx, Rail 10):
 * the BULK EDIT bar. Presentational; selection + state live in the parent.
 * Shown when ≥1 registry row is selected. The conservative write policy is
 * printed on the bar itself: worlds are ADDED, groups only FILL blanks
 * (overwrite is an explicit checkbox), tags only APPEND.
 */
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { isBulkOpEmpty } from "@/lib/admin/bulk-edit";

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
    <Surface variant="raised" className="overflow-hidden border-brand-deep" aria-label="Bulk edit" data-number-locale="latin">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b-2 border-brand-deep bg-brand/10 px-3 py-1.5">
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
          {count} selected · <span dir="rtl">انتخاب‌شده</span>
        </span>
        <span className="font-mono text-[9px] uppercase tracking-wider text-ink-soft">
          add worlds · fill groups (overwrite opt-in) · append tags
        </span>
      </div>
      <div className="space-y-2 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">add world:</span>
          {verticals.map((v) => {
            const on = draft.verticalIds.includes(v.id);
            return (
              <Button
                key={v.id}
                type="button"
                size="xs"
                variant={on ? "ink" : "outline"}
                aria-pressed={on}
                onClick={() => onToggleVertical(v.id)}
                className="font-mono text-[9px] uppercase tracking-wider"
              >
                {v.id} · <span dir="rtl">{v.nameFa}</span>
              </Button>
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
                  <SelectTrigger aria-label={`group for ${vid}`} className="h-8 w-36 bg-cream font-mono text-[10px] uppercase">
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent className="font-mono text-xs">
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
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">add tag:</span>
            {tagOptions.map((t) => {
              const on = draft.tagSlugs.includes(t.slug);
              return (
                <Button
                  key={t.slug}
                  type="button"
                  size="xs"
                  variant={on ? "default" : "outline"}
                  aria-pressed={on}
                  onClick={() => onToggleTag(t.slug)}
                  title={`${t.group ?? ""} — ${t.nameFa}`}
                  className="font-mono text-[9px] uppercase tracking-wider"
                >
                  {t.slug}
                </Button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t-2 border-line pt-2">
          <label className="flex cursor-pointer items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
            <input
              type="checkbox"
              checked={draft.overwrite}
              onChange={onToggleOverwrite}
              className="h-4 w-4 cursor-pointer rounded-base border border-border accent-[var(--color-brand)]"
            />
            overwrite existing groups
          </label>
          <Button
            type="button"
            size="sm"
            onClick={onApply}
            disabled={empty || busy}
            className="font-mono text-[10px] uppercase tracking-widest"
          >
            Apply to {count}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClear}
            className="font-mono text-[10px] uppercase tracking-widest"
          >
            Clear
          </Button>
        </div>
      </div>
    </Surface>
  );
}
