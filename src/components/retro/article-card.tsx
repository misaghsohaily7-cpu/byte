"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import {
  UI,
  getReadingMinutes,
  getVerticalDisplayName,
  type Article,
} from "@/data/client";
import { ImageFrame } from "@/components/retro/image-frame";
import { TagChip } from "@/components/retro/tag-chip";

/**
 * Shared editorial card for the LOG — used on the home page,
 * the family page's "from the log" section and /log itself.
 */
export function ArticleCard({ article }: { article: Article }) {
  const { t, lang, isFa } = useLanguage();
  const ui = UI.home as Record<string, string>;
  const logUi = UI.log as Record<string, string>;
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  return (
    <Link
      href={`/log/${article.slug}`}
      className="group flex flex-col border-2 border-ink bg-surface shadow-hard hover-lift card-hover"
    >
      <ImageFrame
        src={article.cover}
        alt={isFa ? article.title_fa : article.title_en}
        label={`${article.slug.toUpperCase()}.SVG`}
        aspect="aspect-[16/10]"
        className="border-0 border-b-2"
      />
      <div className="flex flex-1 flex-col p-4">
        <p className="font-mono text-[10px] tracking-widest text-ink-soft" dir="ltr">
          {/* Rail F5 — the vertical's LOCALIZED bilingual name, never the raw slug */}
          {article.publish_date} · {getVerticalDisplayName(article.vertical, lang as "fa" | "en")} ·{" "}
          {getReadingMinutes(article, lang)}{" "}
          {t(logUi, "min_read")}
        </p>
        <h3 className="mt-2 font-display text-lg font-bold leading-snug">
          {isFa ? article.title_fa : article.title_en}
        </h3>
        <p className="mt-2 flex-1 text-sm leading-6 text-ink-soft">
          {isFa ? article.excerpt_fa : article.excerpt_en}
        </p>
        {/* tags ride along visually (card is one big <Link>, so non-interactive
            chips) — registry-localized names, they ink up on card hover */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {article.tags.map((tag) => (
            <TagChip key={tag} slug={tag} interactive={false} />
          ))}
        </div>
        <span className="mt-4 inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-widest text-brand-deep">
          {t(ui, "read")}
          <Arrow
            className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:translate-y-0.5 rtl:group-hover:-translate-x-0.5 rtl:group-hover:translate-y-0.5"
            aria-hidden
          />
        </span>
      </div>
    </Link>
  );
}
