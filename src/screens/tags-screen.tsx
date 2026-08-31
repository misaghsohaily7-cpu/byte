"use client";

/**
 * /tags/:slug — aggregated page for ONE registry tag (CHANGE 1).
 * Three published-only sections: RECIPES · LOG NOTES · PANTRY.
 * Terminal hero: TAG.SYS kicker, #name, slug badge, live usage counters,
 * cross-link into the /log tag filter. CollectionPage + ItemList JSON-LD.
 */

import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, getTagBySlug, getTaggables } from "@/data";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";
import { RecipeCard } from "@/components/retro/recipe-card";
import { ArticleCard } from "@/components/retro/article-card";
import { usePageMeta } from "@/hooks/use-page-meta";
import { cn } from "@/lib/utils";

export function TagsScreen() {
  const { slug } = useParams<{ slug: string }>();
  const { t, isFa } = useLanguage();
  const ui = UI.tags as Record<string, string>;
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  const tag = slug ? getTagBySlug(slug) : undefined;
  const taggables = slug
    ? getTaggables(slug)
    : { recipes: [], articles: [], products: [] };
  const label = tag ? (isFa ? tag.name_fa : tag.name_en) : (slug ?? "");

  usePageMeta({
    titleFa: tag ? `#${tag.name_fa}` : "برچسب پیدا نشد",
    titleEn: tag ? `#${tag.name_en}` : "Tag not found",
    descriptionFa: tag ? ui.sub_fa : undefined,
    descriptionEn: tag ? ui.sub_en : undefined,
  });

  /* -------- client-side CollectionPage + ItemList JSON-LD -------- */
  useEffect(() => {
    if (!tag) return;
    const items = [
      ...taggables.recipes.map(
        (r) => `https://byte.food/#/recipes/${r.slug}`,
      ),
      ...taggables.articles.map(
        (a) => `https://byte.food/#/log/${a.slug}`,
      ),
    ];
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.text = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: `#${label}`,
      inLanguage: isFa ? "fa" : "en",
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: items.length,
        itemListElement: items.map((url, i) => ({
          "@type": "ListItem",
          position: i + 1,
          url,
        })),
      },
    });
    document.head.appendChild(script);
    return () => {
      document.head.removeChild(script);
    };
  }, [tag?.slug, isFa]);

  /* ---------------- not found: CRUMB state ---------------- */
  if (!tag) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center bg-cream px-6 py-24 text-center">
        <PixelCrumb size={120} />
        <h1 className="mt-6 max-w-[40ch] font-display text-2xl font-bold">
          {t(ui, "not_found")}
        </h1>
        <p className="mt-2 font-pixel text-[9px] tracking-widest text-ink-soft">ERR_NO_TAG</p>
        <RetroButton asChild tone="primary" className="mt-8 font-mono text-xs">
          <Link to="/log">{t(ui, "back")}</Link>
        </RetroButton>
      </div>
    );
  }

  const groups = [
    { key: "recipes" as const, items: taggables.recipes, title: t(ui, "recipes") },
    { key: "notes" as const, items: taggables.articles, title: t(ui, "notes") },
    { key: "pantry" as const, items: taggables.products, title: t(ui, "pantry") },
  ];
  const pad2 = (n: number) => String(n).padStart(2, "0");

  return (
    <div className="flex flex-1 flex-col">
      <Breadcrumbs
        items={[{ label: t(ui, "title") }, { label: `#${label}` }]}
      />

      {/* ---------------- hero ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-brand-deep" dir="ltr">
            {ui.kicker}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">
              #{label}
            </h1>
            <span
              className="border-2 border-ink bg-surface px-2 py-0.5 font-mono text-[11px] font-bold uppercase tracking-widest text-ink-soft"
              dir="ltr"
            >
              {tag.slug}
            </span>
          </div>

          <p className="mt-4 max-w-[60ch] text-start leading-7 text-ink-soft">
            {t(ui, "sub")}
          </p>

          {/* live usage counters — mono, latin digits in both languages */}
          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[11px] font-bold uppercase tracking-widest text-ink-soft">
            {groups.map((g) => (
              <span key={g.key} className="inline-flex items-center gap-1.5">
                <span aria-hidden className="inline-block h-2 w-2 bg-brand" />
                <span dir="ltr">{pad2(g.items.length)}</span>
                {g.title}
              </span>
            ))}
          </div>

          {taggables.articles.length > 0 && (
            <RetroButton asChild tone="ghost" className="mt-6 font-mono text-xs">
              <Link to={`/log?tag=${encodeURIComponent(tag.slug)}`}>
                {t(ui, "in_log")}
                <Arrow className="h-4 w-4" aria-hidden />
              </Link>
            </RetroButton>
          )}
        </div>
      </section>

      {/* ---------------- content groups ---------------- */}
      {groups.map(
        (g, gi) =>
          g.items.length > 0 && (
            <section
              key={g.key}
              aria-label={g.title}
              className={cn(
                "border-b-2 border-ink",
                gi % 2 === 0 ? "bg-surface" : "bg-cream",
              )}
            >
              <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-brand-deep" dir="ltr">
                  {`${g.key.toUpperCase()}.SYS`}
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
                  {g.title}
                </h2>

                {g.key === "pantry" ? (
                  /* pantry rows: name + blurb + mono price */
                  <div className="mt-8 grid gap-4 md:grid-cols-2">
                    {taggables.products.map((p) => {
                      const name = isFa ? p.name_fa : p.name_en;
                      const blurb = isFa ? p.blurb_fa : p.blurb_en;
                      const price = (isFa ? p.price_fa : p.price_en) ?? "";
                      return (
                        <div
                          key={p.slug}
                          className="flex items-center justify-between gap-4 border-2 border-ink bg-surface p-4 shadow-hard hover-lift"
                        >
                          <div className="min-w-0">
                            <p className="font-display text-lg font-bold leading-snug">{name}</p>
                            <p className="mt-1 text-sm leading-6 text-ink-soft">{blurb}</p>
                          </div>
                          <div className="shrink-0 text-end">
                            {price && (
                              <p className="font-mono text-sm font-bold">{price}</p>
                            )}
                            <p
                              className="mt-1 font-mono text-[10px] uppercase tracking-widest text-ink-soft"
                              dir="ltr"
                            >
                              {p.slug.toUpperCase()}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                    {g.key === "recipes"
                      ? taggables.recipes.map((r) => <RecipeCard key={r.slug} recipe={r} />)
                      : taggables.articles.map((a) => <ArticleCard key={a.slug} article={a} />)}
                  </div>
                )}
              </div>
            </section>
          ),
      )}
    </div>
  );
}
