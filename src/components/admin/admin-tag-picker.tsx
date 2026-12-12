"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { ARTICLE_TYPES, getArticleTypeMeta } from "@/lib/article-types";
import { ArticleTypeIcon } from "@/components/retro/article-type-badge";
import { TAG_GROUPS } from "@/lib/tag-groups";
import { normalizeFa } from "@/data/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type AdminTagOption = {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  group?: string | null;
};

/**
 * Searchable, group-filterable tag selector shared by admin article/news
 * create and edit screens.
 */
export function AdminTagPicker({
  tags,
  selectedSlugs,
  onToggle,
  lockedSlugs = [],
  compact = false,
}: {
  tags: readonly AdminTagOption[];
  selectedSlugs: readonly string[];
  onToggle: (slug: string) => void;
  lockedSlugs?: readonly string[];
  compact?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState("");

  const selectedSet = useMemo(() => new Set([...selectedSlugs, ...lockedSlugs]), [selectedSlugs, lockedSlugs]);
  const lockedSet = useMemo(() => new Set(lockedSlugs), [lockedSlugs]);
  const tagsBySlug = useMemo(() => new Map(tags.map((t) => [t.slug, t])), [tags]);

  const availableGroups = useMemo(() => {
    const present = new Set<string>();
    for (const tag of tags) {
      if (tag.group) present.add(tag.group);
    }
    return TAG_GROUPS.filter((g) => present.has(g.value));
  }, [tags]);

  const filteredTags = useMemo(() => {
    const q = normalizeFa(query.trim());
    return tags.filter((tag) => {
      if (groupFilter && tag.group !== groupFilter) return false;
      if (!q) return true;
      return [tag.slug, tag.nameFa, tag.nameEn].some((v) => normalizeFa(v).includes(q));
    });
  }, [tags, groupFilter, query]);

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft" data-number-locale="latin">
            TAGS.REG ({selectedSet.size} selected)
          </p>
          <span className="font-body text-[11px] font-semibold text-ink-soft">
            دسته‌بندی نوع مقاله (کلیک سریع)
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5" dir="rtl">
          {ARTICLE_TYPES.map((meta) => {
            const selected = selectedSet.has(meta.slug);
            const locked = lockedSet.has(meta.slug);
            return (
              <Button
                key={meta.slug}
                type="button"
                size="xs"
                disabled={locked}
                variant={selected ? "mustard" : "outline"}
                aria-pressed={selected}
                onClick={() => onToggle(meta.slug)}
                className="gap-1.5 font-body text-xs font-bold"
                title={meta.nameEn}
              >
                <ArticleTypeIcon icon={meta.icon} className="size-3.5" />
                {meta.nameFa}
              </Button>
            );
          })}
        </div>
      </div>

      {selectedSet.size > 0 && (
        <div className="flex flex-wrap gap-1.5 rounded-base border border-line bg-surface-dim p-2">
          {[...selectedSet].map((slug) => {
            const tag = tagsBySlug.get(slug);
            const typeMeta = getArticleTypeMeta(slug);
            const locked = lockedSet.has(slug);
            const label = tag
              ? `${tag.nameFa} / ${tag.nameEn}`
              : typeMeta
                ? `${typeMeta.nameFa} / ${typeMeta.nameEn}`
                : slug;
            return (
              <Button
                key={slug}
                type="button"
                size="xs"
                disabled={locked}
                variant={typeMeta ? "mustard" : "ink"}
                onClick={() => onToggle(slug)}
                title={locked ? "Locked by content type" : "Remove tag"}
                className="gap-1 font-body text-[11px] font-bold"
              >
                <span>#{label}</span>
                {!locked && <X className="size-3" aria-hidden />}
              </Button>
            );
          })}
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-soft" aria-hidden />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="جست‌وجوی برچسب (فارسی، انگلیسی یا slug)..."
          aria-label="Filter tags"
          className="h-9 bg-surface ps-8 text-xs"
        />
      </div>

      {availableGroups.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            size="xs"
            variant={groupFilter === "" ? "ink" : "outline"}
            aria-pressed={groupFilter === ""}
            onClick={() => setGroupFilter("")}
            className="font-body text-[11px] font-bold"
          >
            همه ({tags.length})
          </Button>
          {availableGroups.map((g) => {
            const active = groupFilter === g.value;
            return (
              <Button
                key={g.value}
                type="button"
                size="xs"
                variant={active ? "ink" : "outline"}
                aria-pressed={active}
                onClick={() => setGroupFilter(active ? "" : g.value)}
                className="font-body text-[11px] font-bold"
              >
                {g.nameFa}
              </Button>
            );
          })}
        </div>
      )}

      {tags.length === 0 ? (
        <p className="font-mono text-xs text-ink-soft">no tags in registry</p>
      ) : filteredTags.length === 0 ? (
        <p className="font-body text-xs text-ink-soft">برچسبی با این فیلتر پیدا نشد.</p>
      ) : (
        <div
          className={cn(
            "flex flex-wrap gap-1.5 overflow-y-auto rounded-base border border-line/70 bg-cream p-2",
            compact ? "max-h-48" : "max-h-72",
          )}
        >
          {filteredTags.map((t) => {
            const on = selectedSet.has(t.slug);
            const locked = lockedSet.has(t.slug);
            return (
              <Button
                key={t.id}
                type="button"
                size={compact ? "xs" : "sm"}
                disabled={locked}
                variant={on ? "ink" : "outline"}
                onClick={() => onToggle(t.slug)}
                aria-pressed={on}
                className="font-body text-xs"
              >
                {t.nameEn} / {t.nameFa}
              </Button>
            );
          })}
        </div>
      )}
    </div>
  );
}
