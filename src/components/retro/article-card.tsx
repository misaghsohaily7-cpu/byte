"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Clock } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, getReadingMinutes, type Article, useContent } from "@/data/client";
import { ImageFrame } from "@/components/retro/image-frame";
import { TagChip } from "@/components/retro/tag-chip";
import { Surface } from "@/components/ui/surface";
import { getVerticalColor } from "@/lib/vertical-colors";
import { FavoriteButton } from "@/components/retro/favorite-button";
import { formatRecipeDuration } from "@/lib/recipe-family-summary";
import { cn } from "@/lib/utils";

/**
 * Shared editorial card for the LOG — used on the home page,
 * the family page's "from the log" section and /log itself.
 */
export function ArticleCard({ article }: { article: Article }) {
  const { getVerticalDisplayName, getVertical, getTagBySlug } = useContent();
  const { t, lang, isFa } = useLanguage();
  const ui = UI.home as Record<string, string>;
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const vertical = getVertical(article.vertical);
  const color = getVerticalColor(vertical?.color ?? "mustard");
  const articleTypeTag = article.tags.find((slug) => getTagBySlug(slug)?.group === "article-type");
  const visibleTags = [...new Set([
    ...(articleTypeTag ? [articleTypeTag] : []),
    ...article.tags.filter((slug) => slug !== articleTypeTag).slice(0, articleTypeTag ? 2 : 3),
  ])];
  const localizedDate = new Date(article.publish_date).toLocaleDateString(isFa ? "fa-IR" : "en-US");

  return (
    <Surface {...color.data} variant="raised" interactive className="article-card group relative flex h-full min-w-0 flex-col overflow-hidden border-2 border-border border-s-4 border-s-[var(--vertical-primary)] bg-surface shadow-hard">
      <Link href={`/log/${article.slug}`} aria-label={isFa ? article.title_fa : article.title_en} className="relative block w-full min-w-0 overflow-hidden">
        <ImageFrame
          src={article.cover}
          alt={isFa ? article.title_fa : article.title_en}
          label={`${article.slug.toUpperCase()}.SVG`}
          aspect="aspect-[16/10]"
          className="rounded-none border-0 border-b-2 border-border [&_img]:transition-transform [&_img]:duration-500 group-hover:[&_img]:scale-[1.03]"
        />
        <span className="sr-only">{isFa ? article.title_fa : article.title_en}</span>
      </Link>
      <FavoriteButton slug={article.slug} type="article" />
      <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
        <Link href={`/log/${article.slug}`} className="flex min-w-0 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand">
          <div
            dir={isFa ? "rtl" : "ltr"}
            className={cn(
              "flex min-h-8 flex-wrap items-center gap-x-2 gap-y-1 text-ink-soft",
              isFa ? "font-body text-xs font-medium tracking-normal" : "font-mono text-[10px] leading-5 tracking-wider",
            )}
          >
            {/* Rail F5 — the vertical's LOCALIZED bilingual name, never the raw slug */}
            <span className="inline-flex items-center gap-1.5 rounded-base border border-border/50 bg-surface-dim px-2 py-0.5 font-bold text-ink">
              <span className="size-1.5 rounded-full bg-[var(--vertical-primary)]" aria-hidden />
              <span>{getVerticalDisplayName(article.vertical, lang as "fa" | "en")}</span>
            </span>
            <span dir="ltr" className="text-ink-soft">{localizedDate}</span>
            <span aria-hidden>·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3 shrink-0" aria-hidden />
              {formatRecipeDuration(getReadingMinutes(article, lang), isFa)} {isFa ? "مطالعه" : "read"}
            </span>
          </div>
          <h3 className="mt-2.5 line-clamp-2 min-h-[3rem] font-display text-base font-bold leading-snug text-ink transition-colors group-hover:text-brand-deep sm:text-lg">
            {isFa ? article.title_fa : article.title_en}
          </h3>
          <p className="body-fa mt-2 line-clamp-3 min-h-[4.5rem] text-sm leading-6 text-ink-soft">
            {isFa ? article.excerpt_fa : article.excerpt_en}
          </p>
        </Link>
        <div dir={isFa ? "rtl" : "ltr"} className="mt-3 flex min-h-9 flex-wrap content-start justify-start gap-1.5">
          {visibleTags.map((tag) => <TagChip key={tag} slug={tag} className="article-card-tag" />)}
        </div>
        <Link
          href={`/log/${article.slug}`}
          className={cn(
            "mt-auto inline-flex min-h-10 items-center gap-1.5 border-t-2 border-line pt-3 text-brand-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
            isFa ? "font-body text-xs font-bold tracking-normal" : "font-mono text-xs font-bold uppercase tracking-widest",
          )}
        >
          {t(ui, "read")}
          <Arrow
            className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
            aria-hidden
          />
        </Link>
      </div>
    </Surface>
  );
}
