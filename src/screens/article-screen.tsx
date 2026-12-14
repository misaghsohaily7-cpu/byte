"use client";

/**
 * /log/:slug — a single LOG note.
 * Editorial layout: hero (meta + title + lede) · framed cover · body with
 * drop-cap first paragraph · COPY LINK share ·
 * related recipes · prev/next note navigation (wrap-around).
 * Reading progress bar pinned under the header.
 * Page-level metadata + the Article JSON-LD are rendered server-side by
 * src/app/log/[slug]/page.tsx (R2 Batch B SSR migration).
 */

import { useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpenText, Clock, Link2, ListVideo, MessageSquare, Utensils } from "lucide-react";
import { setLiveTabTitle } from "@/components/system/tab-title";
import { logContentRead } from "@/lib/kitchen-activity";
import { useLanguage } from "@/context/language-context";
import { UI, getReadingMinutes, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { ImageFrame } from "@/components/retro/image-frame";
import { ArticleCard } from "@/components/retro/article-card";
import { ProductCard } from "@/components/retro/product-card";
import { RecipeCard } from "@/components/retro/recipe-card";
import { RelatedPlaylistsSection } from "@/components/retro/related-playlists-section";
import { RelatedToolsSection } from "@/components/retro/related-tools-section";
import { TagChip } from "@/components/retro/tag-chip";
import { ReadingProgress } from "@/components/retro/reading-progress";
import { VideoEmbedPlayer } from "@/components/retro/video-embed-player";
import { ArticleTypeBadge } from "@/components/retro/article-type-badge";
import { resolvePrimaryArticleType } from "@/lib/article-types";
import { formatRecipeDuration } from "@/lib/recipe-family-summary";
import { extractFirstVideoUrl } from "@/lib/video-embeds";
import {
  suggestArticlesForArticle,
  suggestProductsForContent,
  suggestRecipesForArticle,
  suggestToolsForContext,
} from "@/lib/content-graph";
import { resolveFoodImage } from "@/lib/fallback-food-image";
import { AuthorBadge } from "@/components/public/author-badge";
import { useToast } from "@/hooks/use-toast";

const CommentsSection = dynamic(() =>
  import("@/components/retro/comments-section").then((m) => m.CommentsSection),
);
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AccessPaywall } from "@/components/club/access-paywall";
import { AdSlot } from "@/components/ads/ad-slot";
import type { PublicAdBanner } from "@/lib/repositories/ads";
import type { PublicPlaylistSummary } from "@/lib/repositories/playlists";

export function ArticleScreen({
  slug,
  sidebarAd = null,
  memberPlaylists = [],
}: {
  slug: string;
  sidebarAd?: PublicAdBanner | null;
  memberPlaylists?: PublicPlaylistSummary[];
}) {
  const content = useContent();
  const { getArticleBySlug, getArticles, getRelatedRecipes, getVertical } = content;
  const allRecipes = typeof content.getRecipes === "function" ? content.getRecipes() : [];
  const { t, lang, isFa } = useLanguage();
  const ui = UI.log as Record<string, string>;
  const { toast } = useToast();

  const article = getArticleBySlug(slug);
  const vertical = article ? getVertical(article.vertical) : undefined;
  const color = getVerticalColor(vertical?.color ?? "mustard");
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  /* T1 — series siblings (same seriesName, ordered by seriesPosition) */
  const seriesSiblings = article?.series_name
    ? getArticles()
        .filter((a) => a.series_name === article.series_name && a.slug !== article.slug)
        .sort((a, b) => (a.series_position ?? 999) - (b.series_position ?? 999))
    : [];

  /* live tab title — flips with the language toggle (server metadata stays FA) */
  useEffect(() => {
    const a = getArticleBySlug(slug);
    setLiveTabTitle(a ? { fa: a.title_fa, en: a.title_en } : null);
    if (a) {
      logContentRead({
        kind: "article",
        slug: a.slug,
        titleFa: a.title_fa,
        titleEn: a.title_en,
      });
    }
    return () => setLiveTabTitle(null);
  }, [slug, getArticleBySlug]);


  /* ---------------- not found: CRUMB state ---------------- */
  if (!article) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center bg-cream px-6 py-24 text-center">
        <PixelCrumb size={120} />
        <h1 className="mt-6 max-w-[40ch] font-display text-2xl font-bold">{t(ui, "not_found")}</h1>
        <Button asChild className="mt-8 text-xs">
          <Link href="/log">{t(ui, "back_all")}</Link>
        </Button>
      </div>
    );
  }

  const body = isFa ? article.body_fa : article.body_en;
  const primaryType = resolvePrimaryArticleType(article.tags);
  const isVideo = article.tags.includes("video");
  const primaryVideoUrl =
    extractFirstVideoUrl(body) ?? extractFirstVideoUrl(article.body_fa);
  const minutes = getReadingMinutes(article, lang);
  const localizedDate = new Date(article.publish_date).toLocaleDateString(isFa ? "fa-IR" : "en-US");
  const suggestedRecipes =
    allRecipes.length > 0
      ? suggestRecipesForArticle({ article, allRecipes, max: 3 })
      : getRelatedRecipes(article);
  const suggestedToolSlugs = suggestToolsForContext({
    explicitToolSlugs: article.related_tool_ids,
    vertical: article.vertical,
    max: 3,
  }).map((tool) => tool.slug);

  /* prev/next note — keep news inside /news stream when 2+ news exist */
  const all = getArticles(); // date-desc
  const relatedArticles = suggestArticlesForArticle({
    article,
    allArticles: all,
    max: 3,
  });
  const allProducts = typeof content.getProducts === "function" ? content.getProducts() : [];
  const relatedProducts =
    allProducts.length > 0
      ? suggestProductsForContent({
          explicitProductSlugs: article.related_product_ids,
          tags: article.tags,
          vertical: article.vertical,
          allProducts,
          max: 3,
        })
      : (article.related_product_ids ?? [])
          .map((prodSlug) =>
            typeof content.getProductBySlug === "function" ? content.getProductBySlug(prodSlug) : undefined,
          )
          .filter((product): product is NonNullable<typeof product> => Boolean(product?.published))
          .slice(0, 3);
  const videoPool = isVideo ? all.filter((a) => a.tags.includes("video")) : [];
  const navList = videoPool.length >= 2 ? videoPool : all;
  const idx = navList.findIndex((a) => a.slug === article.slug);
  const hasNav = navList.length > 1 && idx >= 0;
  const newer = navList[(idx - 1 + navList.length) % navList.length];
  const older = navList[(idx + 1) % navList.length];

  const backHref = isVideo ? "/videos" : "/log";
  const backLabel = isVideo
    ? isFa
      ? "بازگشت به ویدیوها"
      : "Back to videos"
    : t(ui, "back_log");

  function onShare() {
    const url = window.location.href;
    const okMsg = isFa ? ui.copied_fa : ui.copied_en;
    const failMsg = isFa ? ui.copy_failed_fa : ui.copy_failed_en;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(url)
        .then(() => toast({ description: okMsg }))
        .catch(() => toast({ description: failMsg }));
    } else {
      toast({ description: failMsg });
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <ReadingProgress />
      <Breadcrumbs
        items={[
          isVideo
            ? { label: isFa ? "ویدیوها" : "Videos", to: "/videos" }
            : { label: isFa ? ui.title_fa : ui.title_en, to: "/log" },
          ...(primaryType && !isVideo
            ? [{ label: isFa ? primaryType.nameFa : primaryType.nameEn, to: `/log?type=${primaryType.slug}` }]
            : []),
          { label: isFa ? article.title_fa : article.title_en },
        ]}
      />

      {/* ---------------- editorial reading sub-navbar ---------------- */}
      <nav
        aria-label={backLabel}
        className="no-print z-30 border-b border-line bg-cream md:sticky md:top-[var(--site-header-h)]"
      >
        <div className="mx-auto flex w-full max-w-[var(--shell-page)] items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href={backHref}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-base border border-line bg-surface px-2.5 py-1 text-xs font-bold text-ink transition-colors hover:border-border hover:bg-surface-dim"
            >
              {isFa ? <ArrowRight className="size-3.5" aria-hidden /> : <ArrowLeft className="size-3.5" aria-hidden />}
              <span>{backLabel}</span>
            </Link>
            <Badge className={cn("hidden shrink-0 px-2 py-0.5 text-[11px] font-bold sm:inline-flex", color.chip)}>
              {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : article.vertical}
            </Badge>
            <span className="hidden truncate font-display text-sm font-bold text-ink md:inline-block md:max-w-[22ch] lg:max-w-[34ch]">
              {isFa ? article.title_fa : article.title_en}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {article.takeaways && article.takeaways.length > 0 && (
              <a
                href="#takeaways"
                className="inline-flex shrink-0 items-center gap-1 rounded-base px-2.5 py-1 text-xs font-semibold text-ink-soft transition-colors hover:bg-surface-dim hover:text-ink"
              >
                <span>{t(ui, "nav_takeaways")}</span>
              </a>
            )}
            <a
              href="#article-body"
              className="inline-flex shrink-0 items-center gap-1 rounded-base px-2.5 py-1 text-xs font-semibold text-ink-soft transition-colors hover:bg-surface-dim hover:text-ink"
            >
              <BookOpenText className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">{t(ui, "nav_body")}</span>
            </a>
            {suggestedRecipes.length > 0 && (
              <a
                href="#related-recipes"
                className="inline-flex shrink-0 items-center gap-1 rounded-base px-2.5 py-1 text-xs font-semibold text-ink-soft transition-colors hover:bg-surface-dim hover:text-ink"
              >
                <Utensils className="size-3.5" aria-hidden />
                <span className="hidden lg:inline">{t(ui, "nav_related")}</span>
              </a>
            )}
            <a
              href="#comments"
              className="inline-flex shrink-0 items-center gap-1 rounded-base px-2.5 py-1 text-xs font-semibold text-ink-soft transition-colors hover:bg-surface-dim hover:text-ink"
            >
              <MessageSquare className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">{t(ui, "nav_comments")}</span>
            </a>
            <span
              dir={isFa ? "rtl" : "ltr"}
              className="hidden items-center gap-1 rounded-base border border-line bg-surface-dim px-2 py-1 text-[11px] font-bold text-ink sm:inline-flex"
            >
              <Clock className="size-3 text-brand-deep" aria-hidden />
              {formatRecipeDuration(minutes, isFa)}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onShare}
              aria-label={t(ui, "share_aria")}
              className="h-8 shrink-0 gap-1.5 px-2.5 text-xs font-bold"
            >
              <Link2 className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">{t(ui, "share")}</span>
            </Button>
          </div>
        </div>
      </nav>

      {/* ---------------- hero ---------------- */}
      <section className="border-b-2 border-border bg-cream">
        <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 md:py-14">
          {ui.read_kicker && (
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
              {ui.read_kicker}
            </p>
          )}

          <div
            className={cn(
              "mt-3 flex flex-wrap items-center gap-2 text-ink-soft",
              isFa ? "font-body text-xs font-semibold tracking-normal" : "font-mono text-[11px] uppercase tracking-widest",
            )}
          >
            <Badge
              className={cn(
                "px-2.5 py-0.5 font-bold",
                color.chip,
              )}
            >
              {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : article.vertical}
            </Badge>
            {primaryType && (
              <Link href={`/log?type=${encodeURIComponent(primaryType.slug)}`}>
                <ArticleTypeBadge meta={primaryType} isFa={isFa} useFullLabel />
              </Link>
            )}
            <span dir="ltr">{localizedDate}</span>
            <span aria-hidden className="text-ink-soft/50">
              ·
            </span>
            <span dir={isFa ? "rtl" : "ltr"} className="inline-flex items-center gap-1 font-bold text-ink">
              <Clock className="size-3.5 text-brand-deep" aria-hidden />
              {formatRecipeDuration(minutes, isFa)} {isFa ? "مطالعه" : "read"}
            </span>
          </div>

          <h1 className="mt-4 font-display text-4xl font-bold leading-[1.15] sm:text-5xl">
            {isFa ? article.title_fa : article.title_en}
          </h1>

          {/* C1 — author attribution (absent when unattributed) */}
          {article.author && <AuthorBadge author={article.author} />}

          {/* D1 measure: lead 60ch */}
          <p className="measure-lead mt-5 border-s-4 border-brand ps-4 text-lg leading-8 text-ink-soft">
            {isFa ? article.excerpt_fa : article.excerpt_en}
          </p>

          {primaryType?.slug === "sponsored" && (
            <p className="mt-4 rounded-base border-2 border-border bg-surface-dim px-3.5 py-2 font-body text-xs font-semibold text-ink">
              {isFa
                ? "رپورتاژ و محتوای تبلیغاتی — تهیه و منتشرشده با حمایت همکار تجاری بایت."
                : "Sponsored editorial — published in partnership with a BYTE sponsor."}
            </p>
          )}

          <div className="mt-7 flex flex-wrap items-center gap-4">
            <Button
              type="button"
              variant="outline"
              onClick={onShare}
              aria-label={t(ui, "share_aria")}
              className="no-print text-xs"
            >
              <Link2 className="h-4 w-4" aria-hidden />
              {t(ui, "share")}
            </Button>
            {/* tags are real links to their /tags/:slug aggregate page
                (deep-read → discovery) */}
            <div className="flex flex-wrap items-center gap-1.5">
              {article.tags.map((tag) => (
                <TagChip key={tag} slug={tag} />
              ))}
            </div>
          </div>

          {memberPlaylists.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {memberPlaylists.map((pl) => (
                <Link
                  key={pl.id}
                  href={`/playlists/${pl.slug}`}
                  className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-base border border-border bg-mustard/20 px-2.5 py-1 text-xs font-semibold text-ink break-words transition-colors hover:bg-mustard hover:text-ink-on-accent"
                >
                  <ListVideo className="size-3.5 text-brand-deep" aria-hidden />
                  {isFa ? `در مجموعهٔ: ${pl.titleFa}` : `In collection: ${pl.titleEn}`}
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ---------------- T1 series badge + key takeaways (near top) ---------------- */}
      {(article.series_name || (article.takeaways && article.takeaways.length > 0)) && (
        <section aria-label="article extras" className="border-b-2 border-border bg-cream">
          <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8 sm:px-6">
            {/* series badge + sibling links (only when seriesName is set) */}
            {article.series_name && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="mustard" className="px-2 py-0.5 text-[10px] font-bold tracking-widest shadow-hard-sm">
                  {isFa ? "مجموعه" : "SERIES"}: {article.series_name}
                  {article.series_position != null ? ` · ${isFa ? "قسمت" : "PART"} ${article.series_position}` : ""}
                </Badge>
                {seriesSiblings.map((sib) => (
                  <Link
                    key={sib.slug}
                    href={`/log/${sib.slug}`}
                    className="inline-flex min-h-[30px] items-center rounded-base border-2 border-line bg-surface px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft shadow-hard-sm hover:border-border hover:text-ink"
                  >
                    {isFa ? sib.title_fa : sib.title_en}
                    {sib.series_position != null
                      ? isFa
                        ? ` · قسمت ${sib.series_position}`
                        : ` · P${sib.series_position}`
                      : ""}
                  </Link>
                ))}
              </div>
            )}

            {/* KEY TAKEAWAYS — bulleted box, mustard left border */}
            {article.takeaways && article.takeaways.length > 0 && (
              <aside
                id="takeaways"
                aria-label={isFa ? "نکات کلیدی" : "key takeaways"}
                className="scroll-mt-36 surface-raised border-s-4 border-s-mustard p-5"
              >
                <p
                  className={cn(
                    "font-bold text-brand-deep",
                    isFa ? "font-body text-xs tracking-normal" : "font-mono text-[10px] uppercase tracking-widest",
                  )}
                >
                  {isFa ? "نکات کلیدی" : "KEY TAKEAWAYS"}
                </p>
                <ul className="mt-3 list-disc space-y-2 ps-5">
                  {article.takeaways.map((row, i) => {
                    const text = (isFa ? row.text_fa : row.text_en) || row.text_en || row.text_fa;
                    return (
                      <li key={i} dir={isFa ? "rtl" : "ltr"} className="text-sm leading-7 text-ink">
                        {text}
                      </li>
                    );
                  })}
                </ul>
              </aside>
            )}
          </div>
        </section>
      )}

      {/* ---------------- cover / primary video ---------------- */}
      <section className="border-b-2 border-border bg-surface">
        <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
          {primaryVideoUrl && !article.content_locked ? (
            <VideoEmbedPlayer
              url={primaryVideoUrl}
              title={isFa ? article.title_fa : article.title_en}
              poster={article.cover || undefined}
            />
          ) : (
            <ImageFrame
              src={resolveFoodImage(article.cover, {
                verticalId: article.vertical,
                kind: "article",
                slug: article.slug,
              })}
              alt={isFa ? article.title_fa : article.title_en}
              aspect="aspect-[16/9]"
              className="shadow-hard-lg hover-lift-lg"
            />
          )}
        </div>
      </section>

      {/* ---------------- body ---------------- */}
      <section id="article-body" aria-label={isFa ? article.title_fa : article.title_en} className="scroll-mt-36 bg-cream">
        {article.content_locked && (
          <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 md:py-14">
            <AccessPaywall
              level={article.access_level ?? "club"}
              isFa={isFa}
              fromSlug={article.slug}
              summary={article.locked_summary}
            />
          </div>
        )}
        <div
          className={cn(
            "mx-auto w-full px-4 py-10 sm:px-6 md:py-14",
            sidebarAd
              ? "max-w-6xl lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-8"
              : "max-w-3xl",
          )}
        >
          <div className={cn(sidebarAd && "mx-auto w-full max-w-3xl")}>
            <div className="space-y-6">
              {/* R4c-2: BLOCK model — paragraphs render EXACTLY as the
                  string[] era did (drop cap on the FIRST paragraph);
                  images render in a retro frame. */}
              {(() => {
                const firstParagraphIdx = body.findIndex(
                  (b) => b.type === "paragraph",
                );
                const primaryVideoIdx =
                  primaryVideoUrl && !article.content_locked
                    ? body.findIndex((b) => b.type === "video" && b.url === primaryVideoUrl)
                    : -1;
                return body.map((block, i) => {
                  if (block.type === "video") {
                    if (i === primaryVideoIdx) {
                      return null;
                    }
                    return (
                      <VideoEmbedPlayer
                        key={i}
                        url={block.url}
                        title={
                          (isFa ? block.caption_fa : block.caption_en) ||
                          (isFa ? article.title_fa : article.title_en)
                        }
                      />
                    );
                  }
                  if (block.type === "image") {
                    return (
                      <figure
                        key={i}
                        className="surface-raised"
                      >
                        { }
                        <img
                          src={block.src}
                          alt={isFa ? block.alt_fa ?? "" : block.alt_en ?? ""}
                          width={800}
                          height={500}
                          className="h-auto w-full object-cover"
                          loading="lazy"
                          decoding="async"
                        />
                        {(isFa ? block.alt_fa : block.alt_en) && (
                          <figcaption
                            dir={isFa ? "rtl" : "ltr"}
                            className="border-t-2 border-line px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-soft"
                          >
                            {isFa ? block.alt_fa : block.alt_en}
                          </figcaption>
                        )}
                      </figure>
                    );
                  }
                  const isFirstParagraph = i === firstParagraphIdx;
                  return isFirstParagraph ? (
                    <p
                      key={i}
                      className="measure-body text-lg font-medium leading-9 text-ink first-letter:float-start first-letter:me-3 first-letter:mt-1 first-letter:font-display first-letter:text-6xl first-letter:font-bold first-letter:leading-[0.75] first-letter:text-brand-deep"
                    >
                      {block.text}
                    </p>
                  ) : (
                    <p key={i} className="measure-body leading-8 text-ink-soft">
                      {block.text}
                    </p>
                  );
                });
              })()}
            </div>

            {/* footer meta rail */}
            <div className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t-2 border-line pt-6">
              <p
                className={cn(
                  "text-ink-soft",
                  isFa ? "font-body text-xs font-medium tracking-normal" : "font-mono text-[10px] uppercase tracking-widest",
                )}
              >
                {t(ui, "published")}: <span dir="ltr">{localizedDate}</span>
              </p>
              <p
                className={cn(
                  "text-ink-soft",
                  isFa ? "font-body text-xs font-medium tracking-normal" : "font-mono text-[10px] uppercase tracking-widest",
                )}
              >
                {isFa ? "پایان مقاله · مجله بایت" : "BYTE JOURNAL"}
              </p>
            </div>
          </div>

          {sidebarAd && (
            <div className="mt-8 lg:sticky lg:top-[calc(var(--site-header-h)+4.25rem)] lg:mt-0 lg:max-h-[calc(100dvh-var(--site-header-h)-5.25rem)] lg:self-start lg:overflow-y-auto lg:pe-1 lg:pb-1">
              <AdSlot slot="detail_sidebar" ad={sidebarAd} />
            </div>
          )}
        </div>
      </section>

      {/* ---------------- related playlists & tools ---------------- */}
      <RelatedPlaylistsSection playlists={memberPlaylists} variant="article" surface="cream" />

      {!article.content_locked && (
        <RelatedToolsSection toolSlugs={suggestedToolSlugs} surface="surface" />
      )}

      {/* ---------------- related recipes ---------------- */}
      {suggestedRecipes.length > 0 && (
        <section
          id="related-recipes"
          aria-label={t(ui, "related_title")}
          className="scroll-mt-36 border-t border-line/70 bg-cream"
        >
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
            {ui.related_kicker && (
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
                {ui.related_kicker}
              </p>
            )}
            <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
              {t(ui, "related_title")}
            </h2>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {suggestedRecipes.map((recipe) => (
                <RecipeCard key={recipe.slug} recipe={recipe} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ---------------- related articles & news ---------------- */}
      {relatedArticles.length > 0 && (
        <section
          id="related-articles"
          aria-label={isFa ? "مقاله‌ها و اخبار مرتبط" : "Related articles & news"}
          className="scroll-mt-36 border-t border-line/70 bg-cream"
        >
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
            <h2 className="flex items-center gap-2.5 font-display text-2xl font-bold sm:text-3xl">
              <span aria-hidden className="inline-block h-6 w-1.5 shrink-0 rounded-full bg-brand" />
              {isFa ? "مقاله‌ها و اخبار مرتبط" : "Related articles & news"}
            </h2>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {relatedArticles.map((item) => (
                <ArticleCard key={item.slug} article={item} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ---------------- related products ---------------- */}
      {relatedProducts.length > 0 && (
        <section
          id="related-products"
          aria-label={isFa ? "محصولات مرتبط" : "Related products"}
          className="scroll-mt-36 border-t border-line/70 bg-cream"
        >
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
            <h2 className="flex items-center gap-2.5 font-display text-2xl font-bold sm:text-3xl">
              <span aria-hidden className="inline-block h-6 w-1.5 shrink-0 rounded-full bg-brand" />
              {isFa ? "محصولات مرتبط" : "Related products"}
            </h2>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {relatedProducts.map((product) => (
                <ProductCard key={product.slug} product={product} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ---------------- prev / next note ---------------- */}
      {hasNav && (
        <nav aria-label={t(ui, "next_en")} className="no-print border-t-2 border-border bg-cream">
          <div className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-10 sm:grid-cols-2 sm:px-6 md:py-12">
            {[
              { note: newer, label: isFa ? ui.next_fa : ui.next_en },
              { note: older, label: isFa ? ui.prev_fa : ui.prev_en },
            ].map(({ note, label }) => (
              <Link
                key={`${label}-${note.slug}`}
                href={`/log/${note.slug}`}
                className="group flex items-center justify-between gap-4 surface-raised p-5 hover-lift"
              >
                <div className="min-w-0">
                  <p
                    className={cn(
                      "text-ink-soft",
                      isFa ? "font-body text-xs font-semibold tracking-normal" : "font-mono text-[10px] uppercase tracking-widest",
                    )}
                  >
                    {label}
                  </p>
                  <p className="mt-1 truncate font-display text-lg font-bold group-hover:text-brand-deep">
                    {isFa ? note.title_fa : note.title_en}
                  </p>
                </div>
                <Arrow
                  className="h-5 w-5 shrink-0 text-ink-soft transition-colors group-hover:text-brand-deep"
                  aria-hidden
                />
              </Link>
            ))}
          </div>
        </nav>
      )}

      {/* ---------------- comments (R5a item 4) ---------------- */}
      <div id="comments" className="scroll-mt-36">
        <CommentsSection contentType="article" contentId={article.id} />
      </div>
    </div>
  );
}
