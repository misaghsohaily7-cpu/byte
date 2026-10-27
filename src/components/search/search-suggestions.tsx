"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { normalizeFa, useContent, type SearchHit } from "@/data/client";
import { localizeDigits } from "@/lib/design/numbers";
import { cn } from "@/lib/utils";

function resultHref(hit: SearchHit): string {
  if (hit.type === "article") return `/log/${hit.slug}`;
  if (hit.type === "variation") return `/recipes/${hit.recipeSlug}/${hit.slug}`;
  return `/recipes/${hit.slug}`;
}

function resultType(hit: SearchHit, isFa: boolean) {
  if (hit.type === "recipe") return { label: isFa ? "دستور" : "RECIPE", color: "bg-mustard text-ink" };
  if (hit.type === "variation") return { label: isFa ? "روایت" : "VARIATION", color: "bg-brand-deep text-surface" };
  return { label: isFa ? "مقاله" : "ARTICLE", color: "bg-leaf-deep text-surface" };
}

/** Small, client-side preview over the already-loaded catalog; full search remains server-backed. */
export function SearchSuggestions({
  query,
  isFa,
  onSelect,
  className,
}: {
  query: string;
  isFa: boolean;
  onSelect?: () => void;
  className?: string;
}) {
  const { searchByte } = useContent();
  const [readyQuery, setReadyQuery] = useState("");
  const normalizedQuery = query.trim();

  useEffect(() => {
    if (normalizedQuery.length < 2) {
      setReadyQuery("");
      return;
    }
    const timeout = window.setTimeout(() => setReadyQuery(normalizedQuery), 100);
    return () => window.clearTimeout(timeout);
  }, [normalizedQuery]);

  const results = useMemo(
    () => {
      if (!readyQuery) return [];
      const needle = normalizeFa(readyQuery);
      const terms = needle.split(/\s+/).filter(Boolean);
      return searchByte(readyQuery)
        .map((hit, index) => {
          const title = normalizeFa(`${hit.titleFa} ${hit.titleEn}`);
          const titleMatches = terms.filter((term) => title.includes(term)).length;
          const score = titleMatches === terms.length
            ? title.startsWith(needle) ? 0 : 1
            : titleMatches > 0 ? 2 : 3;
          return { hit, index, score };
        })
        .sort((a, b) => a.score - b.score || a.index - b.index)
        .slice(0, 5)
        .map(({ hit }) => hit);
    },
    [readyQuery, searchByte],
  );

  if (normalizedQuery.length < 2) return null;
  const waiting = readyQuery !== normalizedQuery;
  const AllArrow = isFa ? ArrowLeft : ArrowRight;

  return (
    <aside
      aria-label={isFa ? "پیشنهادهای فوری جستجو" : "Quick search suggestions"}
      aria-busy={waiting}
      className={cn("mt-3 border-2 border-ink bg-surface text-ink shadow-hard-sm", className)}
    >
      <div className="flex items-center justify-between gap-3 border-b-2 border-line px-3 py-2.5 sm:px-4">
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]">
          {isFa ? "پیشنهادهای فوری" : "QUICK MATCHES"}
        </span>
        {!waiting && results.length > 0 && (
          <span dir="ltr" className="font-mono text-[10px] font-bold text-brand-deep">
            {localizeDigits(String(results.length), isFa ? "fa" : "en")}
          </span>
        )}
      </div>

      {waiting ? (
        <p role="status" className="px-4 py-4 text-sm text-ink-soft">
          {isFa ? "در حال پیدا کردن نتیجه‌ها…" : "Finding matches…"}
        </p>
      ) : results.length > 0 ? (
        <ul className="max-h-[min(55vh,24rem)] overflow-y-auto p-2">
          {results.map((hit) => {
            const badge = resultType(hit, isFa);
            return (
              <li key={`${hit.type}-${hit.slug}`}>
                <Link
                  href={resultHref(hit)}
                  onClick={onSelect}
                  className="group flex min-h-14 items-center gap-3 border-b border-line px-3 py-2.5 text-start transition-colors last:border-b-0 hover:bg-mustard hover:text-ink focus-visible:bg-mustard focus-visible:text-ink focus-visible:outline-none"
                >
                  <span dir="ltr" className={cn("shrink-0 border border-ink px-2 py-1 font-mono text-[9px] font-bold tracking-wider", badge.color)}>
                    {badge.label}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-sm font-bold">
                      {isFa ? hit.titleFa : hit.titleEn}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-ink-soft group-hover:text-ink/75">
                      {isFa ? hit.excerptFa : hit.excerptEn}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-4 py-4 text-sm leading-6 text-ink-soft">
          {isFa
            ? "در پیشنهادهای فوری نتیجه‌ای نیست؛ جستجوی کامل را ادامه بده."
            : "No quick matches. Continue to the full search."}
        </p>
      )}

      <Link
        href={`/search?q=${encodeURIComponent(normalizedQuery)}`}
        onClick={onSelect}
        className="flex min-h-11 items-center justify-between gap-3 border-t-2 border-line bg-surface-dim px-4 py-2 text-sm font-bold text-brand-deep transition-colors hover:bg-mustard hover:text-ink focus-visible:bg-mustard focus-visible:text-ink focus-visible:outline-none"
      >
        <span>{isFa ? "دیدن همهٔ نتایج" : "VIEW ALL RESULTS"}</span>
        <AllArrow className="size-4 shrink-0" aria-hidden />
      </Link>
    </aside>
  );
}
