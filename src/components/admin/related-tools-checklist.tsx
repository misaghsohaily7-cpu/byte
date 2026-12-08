"use client";

import { useMemo, useState } from "react";
import { Search, Wrench, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { CALCULATORS } from "@/lib/tools/calculator-registry";
import { cn } from "@/lib/utils";

export interface RelatedToolsChecklistProps {
  value: string[];
  onChange: (next: string[]) => void;
  /** Optional vertical id (e.g. "bakery", "coffee") to sort & badge matching tools first */
  verticalId?: string | null;
  titleFa?: string;
  titleEn?: string;
  hint?: string;
  compact?: boolean;
}

/**
 * Direct checkbox checklist for linking live BYTE tools/calculators to any
 * recipe, variation, article, or product while creating or editing it.
 */
export function RelatedToolsChecklist({
  value,
  onChange,
  verticalId,
  titleFa = "ابزارهای مرتبط و پیشنهادی",
  titleEn = "Related / Recommended Tools",
  hint = "ابزارهایی را که می‌خواهید در پایین صفحه به کاربر پیشنهاد شوند تیک بزنید.",
  compact = false,
}: RelatedToolsChecklistProps) {
  const [query, setQuery] = useState("");
  const selectedSet = useMemo(() => new Set(value), [value]);

  const liveTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = CALCULATORS.filter((tool) => tool.status === "live");
    const sorted = [...list].sort((a, b) => {
      const aMatch = verticalId && a.vertical === verticalId ? 1 : 0;
      const bMatch = verticalId && b.vertical === verticalId ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return 0;
    });
    if (!q) return sorted;
    return sorted.filter(
      (tool) =>
        tool.nameFa.toLowerCase().includes(q) ||
        tool.nameEn.toLowerCase().includes(q) ||
        tool.slug.toLowerCase().includes(q) ||
        tool.vertical.toLowerCase().includes(q),
    );
  }, [query, verticalId]);

  const liveSlugs = useMemo(
    () => new Set(CALCULATORS.filter((tool) => tool.status === "live").map((tool) => tool.slug)),
    [],
  );
  const staleSlugs = useMemo(
    () => value.filter((slug) => !liveSlugs.has(slug)),
    [value, liveSlugs],
  );

  function toggleSlug(slug: string) {
    if (selectedSet.has(slug)) {
      onChange(value.filter((item) => item !== slug));
      return;
    }
    onChange([...value, slug]);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Wrench className="size-4 text-brand-deep" aria-hidden />
            <p className="text-sm font-bold text-ink">{titleFa}</p>
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft" dir="ltr">
              {titleEn}
            </span>
          </div>
          {hint && <p className="mt-0.5 text-xs text-ink-soft">{hint}</p>}
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={value.length > 0 ? "mustard" : "outline"} className="font-mono text-[10px]">
            {value.length} انتخاب‌شده / selected
          </Badge>
          {value.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onChange([])}
              className="h-7 px-2 text-xs text-ink-soft hover:text-ink"
            >
              پاک‌کردن همه
            </Button>
          )}
        </div>
      </div>

      {!compact && (
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-3.5 -translate-y-1/2 text-ink-soft" aria-hidden />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جست‌وجوی ابزار (مثلاً نان، پیتزا، قهوه...)"
            className="h-9 ps-8 text-xs"
            aria-label="جست‌وجوی ابزارهای بایت"
          />
        </div>
      )}

      {staleSlugs.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-base border border-border bg-cream px-3 py-2 text-xs">
          <span className="text-ink-soft">ابزارهای غیرفعال یا نامعتبر:</span>
          {staleSlugs.map((slug) => (
            <Button
              key={slug}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => toggleSlug(slug)}
              className="h-6 gap-1 px-2 font-mono text-[10px]"
            >
              {slug}
              <X className="size-3" aria-hidden />
            </Button>
          ))}
        </div>
      )}

      {liveTools.length === 0 ? (
        <p className="rounded-base border border-dashed border-line px-3 py-4 text-center text-xs text-ink-soft">
          ابزاری با این عبارت پیدا نشد.
        </p>
      ) : (
        <div className={cn("grid gap-2.5", compact ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3")}>
          {liveTools.map((tool) => {
            const checked = selectedSet.has(tool.slug);
            const suggested = Boolean(verticalId && tool.vertical === verticalId);
            return (
              <label
                key={tool.slug}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-base border-2 p-3 transition-colors",
                  checked
                    ? "border-border bg-mustard/15 shadow-hard-xs"
                    : "border-line bg-cream/60 hover:border-border hover:bg-surface",
                )}
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={() => toggleSlug(tool.slug)}
                  className="mt-0.5"
                />
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold leading-5 text-ink">{tool.nameFa}</span>
                    {suggested && (
                      <Badge variant="mustard" className="px-1.5 py-0 text-[9px] font-bold">
                        پیشنهادی
                      </Badge>
                    )}
                  </span>
                  <span className="block truncate font-mono text-[10px] text-ink-soft" dir="ltr">
                    {tool.nameEn} · /tools/{tool.slug}
                  </span>
                  {!compact && (
                    <span className="line-clamp-2 block text-[11px] leading-4 text-ink-soft">
                      {tool.descFa}
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
