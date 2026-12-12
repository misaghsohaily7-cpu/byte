"use client";

import { Clock } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, getReadingMinutes, type Article, useContent } from "@/data/client";
import { TagChip } from "@/components/retro/tag-chip";
import { ArticleTypeBadge } from "@/components/retro/article-type-badge";
import { resolvePrimaryArticleType } from "@/lib/article-types";
import { getVerticalColor } from "@/lib/vertical-colors";
import { FavoriteButton } from "@/components/retro/favorite-button";
import { formatRecipeDuration } from "@/lib/recipe-family-summary";
import { resolveFoodImage } from "@/lib/fallback-food-image";
import { Badge } from "@/components/ui/badge";
import { ByteCard, ByteCardPhotoPill } from "@/components/retro/byte-card";
import { cn } from "@/lib/utils";

/**
 * Shared editorial card for the LOG built on the universal ByteCard shell.
 */
export function ArticleCard({ article }: { article: Article }) {
  const { getVerticalDisplayName, getVertical, getTagBySlug } = useContent();
  const { t, lang, isFa } = useLanguage();
  const ui = UI.home as Record<string, string>;
  const vertical = getVertical(article.vertical);
  const color = getVerticalColor(vertical?.color ?? "mustard");
  const articleTypeTag = article.tags.find((slug) => getTagBySlug(slug)?.group === "article-type");
  const visibleTags = [
    ...new Set([
      ...(articleTypeTag ? [articleTypeTag] : []),
      ...article.tags.filter((slug) => slug !== articleTypeTag).slice(0, articleTypeTag ? 2 : 3),
    ]),
  ];
  const localizedDate = new Date(article.publish_date).toLocaleDateString(isFa ? "fa-IR" : "en-US");
  const title = isFa ? article.title_fa : article.title_en;
  const primaryType = resolvePrimaryArticleType(article.tags);
  const coverImage = resolveFoodImage(article.cover, {
    verticalId: article.vertical,
    kind: "article",
    slug: article.slug,
  });

  return (
    <ByteCard
      className="article-card"
      href={`/log/${article.slug}`}
      ariaLabel={title}
      verticalColor={vertical?.color ?? "mustard"}
      isFa={isFa}
      photoSrc={coverImage}
      photoAlt={title}
      topStartBadges={
        <>
          <Badge
            variant="vertical"
            size="sm"
            dir={isFa ? "rtl" : "ltr"}
            {...color.data}
            className={cn("font-bold shadow-hard-xs", color.chip)}
          >
            {getVerticalDisplayName(article.vertical, lang as "fa" | "en")}
          </Badge>
          {primaryType && (
            <ArticleTypeBadge meta={primaryType} isFa={isFa} className="shadow-hard-xs" />
          )}
        </>
      }
      bottomStartPill={
        <ByteCardPhotoPill>
          <Clock className="size-3 shrink-0 text-mustard" aria-hidden />
          <span>
            {formatRecipeDuration(getReadingMinutes(article, lang), isFa)} {isFa ? "مطالعه" : "read"}
          </span>
        </ByteCardPhotoPill>
      }
      topEndAction={<FavoriteButton slug={article.slug} type="article" />}
      title={title}
      description={isFa ? article.excerpt_fa : article.excerpt_en}
      footerLeft={
        <span dir="ltr" className="font-mono text-[11px] font-medium text-ink-soft">
          {localizedDate}
        </span>
      }
      footerCta={t(ui, "read")}
      afterBody={
        visibleTags.length > 0 ? (
          <div dir={isFa ? "rtl" : "ltr"} className="mt-2 flex flex-wrap content-start justify-start gap-1.5">
            {visibleTags.map((tag) => (
              <TagChip key={tag} slug={tag} className="article-card-tag" />
            ))}
          </div>
        ) : undefined
      }
    />
  );
}
