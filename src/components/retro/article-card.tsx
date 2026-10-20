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
import { Surface } from "@/components/ui/surface";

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
    <Surface variant="raised" interactive className="group flex flex-col">
      <Link href={`/log/${article.slug}`} aria-label={isFa ? article.title_fa : article.title_en}>
        <ImageFrame
          src={article.cover}
          alt={isFa ? article.title_fa : article.title_en}
          label={`${article.slug.toUpperCase()}.SVG`}
          aspect="aspect-[16/10]"
          className="border-0 border-b-2"
        />
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <Link href={`/log/${article.slug}`} className="flex flex-1 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand">
          <p className="font-mono text-[10px] tracking-widest text-ink-soft" dir="ltr">
            {/* Rail F5 — the vertical's LOCALIZED bilingual name, never the raw slug */}
            {article.publish_date} · {getVerticalDisplayName(article.vertical, lang as "fa" | "en")} ·{" "}
            {getReadingMinutes(article, lang)}{" "}
            {t(logUi, "min_read")}
          </p>
          <h3 className="mt-2 font-display text-lg font-bold leading-snug">
            {isFa ? article.title_fa : article.title_en}
          </h3>
          <p className="body-fa mt-2 flex-1 text-ink-soft">
            {isFa ? article.excerpt_fa : article.excerpt_en}
          </p>
        </Link>
        {article.tags.length > 0 && (
          <div dir={isFa ? "rtl" : "ltr"} className="mt-3 flex flex-wrap justify-start gap-1.5">
            {article.tags.map((tag) => <TagChip key={tag} slug={tag} />)}
          </div>
        )}
        <Link href={`/log/${article.slug}`} className="mt-4 inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-widest text-brand-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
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
