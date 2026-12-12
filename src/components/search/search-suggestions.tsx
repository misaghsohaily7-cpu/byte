"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpenText, Calculator, ChefHat, ListVideo, Package } from "lucide-react";
import { useContent, type SearchHit } from "@/data/client";
import { resolvePrimaryArticleType } from "@/lib/article-types";
import { localizeDigits } from "@/lib/design/numbers";
import { getVerticalColor } from "@/lib/vertical-colors";
import { isPlaceholderImage } from "@/lib/placeholder-image";
import { resolveFoodImage } from "@/lib/fallback-food-image";
import { cn } from "@/lib/utils";

export function searchHitHref(hit: SearchHit): string {
  if (hit.type === "article") return `/log/${hit.slug}`;
  if (hit.type === "variation") return `/recipes/${hit.recipeSlug}/${hit.slug}`;
  if (hit.type === "tool") return `/tools/${hit.slug}`;
  if (hit.type === "playlist") return `/playlists/${hit.slug}`;
  if (hit.type === "product") return `/shop/${hit.slug}`;
  return `/recipes/${hit.slug}`;
}

function resultType(hit: SearchHit, isFa: boolean) {
  if (hit.type === "recipe") return { label: isFa ? "دستور" : "RECIPE", color: "bg-mustard text-ink-on-accent" };
  if (hit.type === "tool") return { label: isFa ? "ابزار" : "TOOL", color: "bg-brand text-surface" };
  if (hit.type === "playlist") return { label: isFa ? "پلی‌لیست" : "PLAYLIST", color: "bg-ink text-cream" };
  if (hit.type === "article") {
    const category = resolvePrimaryArticleType(hit.tags ?? []);
    if (category) {
      const color =
        category.badgeVariant === "solidBrand"
          ? "bg-brand-deep text-surface"
          : category.badgeVariant === "mustard"
            ? "bg-mustard text-ink-on-accent"
            : category.badgeVariant === "ink"
              ? "bg-ink text-cream"
              : "bg-leaf-deep text-surface";
      return { label: isFa ? category.shortFa : category.shortEn, color };
    }
    return { label: isFa ? "مقاله" : "ARTICLE", color: "bg-leaf-deep text-surface" };
  }
  if (hit.type === "product") return { label: isFa ? "فروشگاه" : "SHOP", color: "bg-surface-dim text-ink" };
  return { label: isFa ? "روایت" : "VARIATION", color: "bg-brand-deep text-surface" };
}

function FallbackIcon({ type }: { type: SearchHit["type"] }) {
  if (type === "tool") return <Calculator className="size-4" aria-hidden />;
  if (type === "playlist") return <ListVideo className="size-4" aria-hidden />;
  if (type === "article") return <BookOpenText className="size-4" aria-hidden />;
  if (type === "product") return <Package className="size-4" aria-hidden />;
  return <ChefHat className="size-4" aria-hidden />;
}

/** Ranked instant preview across recipes, tools, playlists, articles, and shop items. */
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
    if (normalizedQuery.length < 2) return;
    const timeout = window.setTimeout(() => setReadyQuery(normalizedQuery), 100);
    return () => window.clearTimeout(timeout);
  }, [normalizedQuery]);

  const results = useMemo(
    () => (readyQuery ? searchByte(readyQuery).slice(0, 6) : []),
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
        <span className="font-body text-xs font-bold">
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
        <>
          <ul className="max-h-[min(55vh,24rem)] overflow-y-auto p-2">
            {results.map((hit) => {
              const badge = resultType(hit, isFa);
              const color = getVerticalColor(hit.vertical ?? "mustard");
              const usesFoodFallback =
                hit.type === "recipe" || hit.type === "variation" || hit.type === "article" || hit.type === "playlist";
              const thumbSrc = usesFoodFallback
                ? resolveFoodImage(hit.image, { verticalId: hit.vertical, kind: hit.type, slug: hit.slug })
                : hit.image && !isPlaceholderImage(hit.image)
                  ? hit.image
                  : null;
              return (
                <li key={`${hit.type}-${hit.recipeSlug ?? ""}-${hit.slug}`}>
                  <Link
                    href={searchHitHref(hit)}
                    onClick={onSelect}
                    className="group flex min-h-14 items-center gap-3 border-b border-line px-3 py-2 text-start transition-colors last:border-b-0 hover:bg-mustard/25 focus-visible:bg-mustard/25 focus-visible:outline-none"
                  >
                    <div
                      {...color.data}
                      className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-border bg-cream"
                    >
                      {thumbSrc ? (
                        <img
                          src={thumbSrc}
                          alt={isFa ? hit.titleFa : hit.titleEn}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="text-[var(--vertical-primary)]">
                          <FallbackIcon type={hit.type} />
                        </span>
                      )}
                    </div>

                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className={cn("shrink-0 rounded-sm border border-border px-1.5 py-0.5 text-[10px] font-bold", badge.color)}>
                          {badge.label}
                        </span>
                        <span className="truncate font-display text-sm font-bold">
                          {isFa ? hit.titleFa : hit.titleEn}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-ink-soft">
                        {(isFa ? hit.metaFa : hit.metaEn)
                          ? `${isFa ? hit.metaFa : hit.metaEn} · ${isFa ? hit.excerptFa : hit.excerptEn}`
                          : (isFa ? hit.excerptFa : hit.excerptEn)}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="border-t-2 border-line bg-surface-dim px-3 py-2 text-end">
            <Link
              href={`/search?q=${encodeURIComponent(normalizedQuery)}`}
              onClick={onSelect}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-deep hover:underline"
            >
              <span>{isFa ? "مشاهده تمام نتایج" : "See all search results"}</span>
              <AllArrow className="size-3.5" aria-hidden />
            </Link>
          </div>
        </>
      ) : (
        <p className="px-4 py-4 text-sm leading-6 text-ink-soft">
          {isFa
            ? "در پیشنهادهای فوری نتیجه‌ای نیست؛ Enter را بزنید تا جستجوی کامل انجام شود."
            : "No quick matches; press Enter for a full catalog search."}
        </p>
      )}
    </aside>
  );
}
