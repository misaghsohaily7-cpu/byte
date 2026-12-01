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
import { ArrowLeft, ArrowRight, Link2 } from "lucide-react";
import { setLiveTabTitle } from "@/components/system/tab-title";
import { useLanguage } from "@/context/language-context";
import { UI, getReadingMinutes, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { ImageFrame } from "@/components/retro/image-frame";
import { RecipeCard } from "@/components/retro/recipe-card";
import { TagChip } from "@/components/retro/tag-chip";
import { ReadingProgress } from "@/components/retro/reading-progress";
import { formatRecipeDuration } from "@/lib/recipe-family-summary";
import { AuthorBadge } from "@/components/public/author-badge";
import { useToast } from "@/hooks/use-toast";

const CommentsSection = dynamic(() =>
  import("@/components/retro/comments-section").then((m) => m.CommentsSection),
);
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AccessPaywall } from "@/components/club/access-paywall";

export function ArticleScreen({ slug }: { slug: string }) {
  const { getArticleBySlug, getArticles, getRelatedRecipes, getVertical } = useContent();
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
    return () => setLiveTabTitle(null);
  }, [slug, getArticleBySlug]);


  /* ---------------- not found: CRUMB state ---------------- */
  if (!article) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center bg-cream px-6 py-24 text-center">
        <PixelCrumb size={120} />
        <h1 className="mt-6 max-w-[40ch] font-display text-2xl font-bold">{t(ui, "not_found")}</h1>
        <p className="mt-2 font-pixel text-[9px] tracking-widest text-ink-soft">ERR_NO_NOTE</p>
        <Button asChild className="mt-8 text-xs">
          <Link href="/log">{t(ui, "back_all")}</Link>
        </Button>
      </div>
    );
  }

  const body = isFa ? article.body_fa : article.body_en;
  const minutes = getReadingMinutes(article, lang);
  const localizedDate = new Date(article.publish_date).toLocaleDateString(isFa ? "fa-IR" : "en-US");

  /* prev/next note — chronological, wrap-around; hidden when there is only one */
  const all = getArticles(); // date-desc
  const idx = all.findIndex((a) => a.slug === article.slug);
  const hasNav = all.length > 1;
  const newer = all[(idx - 1 + all.length) % all.length];
  const older = all[(idx + 1) % all.length];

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
          { label: isFa ? ui.title_fa : ui.title_en, to: "/log" },
          { label: isFa ? article.title_fa : article.title_en },
        ]}
      />

      {/* ---------------- hero ---------------- */}
      <section className="border-b-2 border-border bg-cream">
        <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {ui.read_kicker}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-ink-soft">
            <Badge
              className={cn(
                "px-2 py-0.5 font-bold",
                color.chip,
              )}
            >
              {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : article.vertical}
            </Badge>
            <span dir="ltr">{localizedDate}</span>
            <span aria-hidden className="text-ink-soft/50">
              ·
            </span>
            <span dir={isFa ? "rtl" : "ltr"} className="font-bold text-ink">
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
                    {sib.series_position != null ? ` · P${sib.series_position}` : ""}
                  </Link>
                ))}
              </div>
            )}

            {/* KEY TAKEAWAYS — bulleted box, mustard left border */}
            {article.takeaways && article.takeaways.length > 0 && (
              <aside
                aria-label={isFa ? "نکات کلیدی" : "key takeaways"}
                className="surface-raised border-s-4 border-s-mustard p-5"
              >
                <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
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

      {/* ---------------- cover ---------------- */}
      <section className="border-b-2 border-border bg-surface">
        <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
          <ImageFrame
            src={article.cover}
            alt={isFa ? article.title_fa : article.title_en}
            label={`${article.slug.toUpperCase()}.SVG`}
            aspect="aspect-[16/9]"
            className="shadow-hard-lg hover-lift-lg"
          />
        </div>
      </section>

      {/* ---------------- body ---------------- */}
      <section aria-label={isFa ? article.title_fa : article.title_en} className="bg-cream">
        {article.content_locked && (
          <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 md:py-14">
            <AccessPaywall level={article.access_level ?? "club"} isFa={isFa} />
          </div>
        )}
        <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 md:py-14">
          <div className="space-y-6">
            {/* R4c-2: BLOCK model — paragraphs render EXACTLY as the
                string[] era did (drop cap on the FIRST paragraph);
                images render in a retro frame. */}
            {(() => {
              const firstParagraphIdx = body.findIndex(
                (b) => b.type === "paragraph",
              );
              return body.map((block, i) => {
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
            <p className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
              {t(ui, "published")}: <span dir="ltr">{localizedDate}</span>
            </p>
            <p className="font-mono text-[10px] uppercase tracking-widest text-ink-soft" dir="ltr">
              EOF · {article.slug.toUpperCase()}.MD
            </p>
          </div>
        </div>
      </section>

      {/* ---------------- related recipes ---------------- */}
      {getRelatedRecipes(article).length > 0 && (
        <section aria-label={t(ui, "related_title")} className="border-t-2 border-border bg-surface-dim">
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
              {ui.related_kicker}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
              {t(ui, "related_title")}
            </h2>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {getRelatedRecipes(article).map((recipe) => (
                <RecipeCard key={recipe.slug} recipe={recipe} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ---------------- prev / next note ---------------- */}
      {hasNav && (
        <nav aria-label={t(ui, "next_en")} className="no-print bg-cream">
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
                  <p className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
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
      <CommentsSection contentType="article" contentId={article.id} />
    </div>
  );
}
