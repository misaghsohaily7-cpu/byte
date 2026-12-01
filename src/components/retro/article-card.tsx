"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, getReadingMinutes, type Article, useContent } from "@/data/client";
import { ImageFrame } from "@/components/retro/image-frame";
import { TagChip } from "@/components/retro/tag-chip";
import { Surface } from "@/components/ui/surface";
import { getVerticalColor } from "@/lib/vertical-colors";
import { FavoriteButton } from "@/components/retro/favorite-button";
import { formatRecipeDuration } from "@/lib/recipe-family-summary";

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

  return (
    <Surface {...color.data} variant="raised" interactive className="article-card group relative flex h-full min-w-0 flex-col overflow-hidden border-s-4 border-s-[var(--vertical-primary)] transition-colors">
      <Link href={`/log/${article.slug}`} aria-label={isFa ? article.title_fa : article.title_en} className="block w-full min-w-0">
        <ImageFrame
          src={article.cover}
          alt={isFa ? article.title_fa : article.title_en}
          label={`${article.slug.toUpperCase()}.SVG`}
          aspect="aspect-[16/10]"
          className="rounded-none border-0 border-b-2 border-border"
        />
        <span className="sr-only">{isFa ? article.title_fa : article.title_en}</span>
      </Link>
      <FavoriteButton slug={article.slug} type="article" />
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <Link href={`/log/${article.slug}`} className="flex min-w-0 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand">
          <p dir={isFa ? "rtl" : "ltr"} className="flex min-h-10 flex-wrap items-center gap-x-2 font-mono text-[10px] leading-5 tracking-widest text-ink-soft">
            {/* Rail F5 — the vertical's LOCALIZED bilingual name, never the raw slug */}
            <span dir="auto">{article.publish_date}</span>
            <span aria-hidden>·</span>
            <span>{getVerticalDisplayName(article.vertical, lang as "fa" | "en")}</span>
            <span aria-hidden>·</span>
            <span>{formatRecipeDuration(getReadingMinutes(article, lang), isFa)} {isFa ? "مطالعه" : "read"}</span>
          </p>
          <h3 className="mt-2 line-clamp-2 min-h-14 font-display text-lg font-bold leading-7">
            {isFa ? article.title_fa : article.title_en}
          </h3>
          <p className="body-fa mt-2 line-clamp-3 min-h-[5.25rem] text-ink-soft leading-7">
            {isFa ? article.excerpt_fa : article.excerpt_en}
          </p>
        </Link>
        <div dir={isFa ? "rtl" : "ltr"} className="mt-3 flex min-h-10 flex-wrap content-start justify-start gap-1.5">
          {visibleTags.map((tag) => <TagChip key={tag} slug={tag} className="article-card-tag" />)}
        </div>
        <Link href={`/log/${article.slug}`} className="mt-auto inline-flex min-h-10 items-center gap-1.5 pt-3 font-mono text-xs font-bold uppercase tracking-widest text-brand-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
          {t(ui, "read")}
          <Arrow
            className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:translate-y-0.5 rtl:group-hover:-translate-x-0.5 rtl:group-hover:translate-y-0.5"
            aria-hidden
          />
        </Link>
      </div>
    </Surface>
  );
}
