"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpenText, ChefHat, ListVideo, Package } from "lucide-react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { ArticleCard } from "@/components/retro/article-card";
import { ProductCard } from "@/components/retro/product-card";
import { RecipeCard } from "@/components/retro/recipe-card";
import { Surface } from "@/components/ui/surface";
import { useLanguage } from "@/context/language-context";
import { useEffect } from "react";
import { setLiveTabTitle } from "@/components/system/tab-title";
import { useContent, type Article, type Product, type RecipeFamily } from "@/data/client";
import type { PublicPlaylistDetail, PublicPlaylistSummary } from "@/lib/repositories/playlists";

type ResolvedEntry = {
  id: string;
  position: number;
  kind: "recipe" | "article" | "product";
  recipe?: RecipeFamily;
  article?: Article;
  product?: Product;
};

function ContentEntry({ entry, index }: { entry: ResolvedEntry; index: number }) {
  const { isFa } = useLanguage();
  const Icon = entry.kind === "recipe" ? ChefHat : entry.kind === "article" ? BookOpenText : Package;
  const typeLabel = entry.kind === "recipe" ? (isFa ? "دستور" : "Recipe")
    : entry.kind === "article" ? (isFa ? "مقاله" : "Article")
      : (isFa ? "محصول" : "Product");
  return (
    <li className="min-w-0">
      <div className="mb-2 flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
        <span className="inline-flex size-7 items-center justify-center border-2 border-ink bg-mustard text-ink-on-accent" dir="ltr">{String(index + 1).padStart(2, "0")}</span>
        <Icon className="size-4 text-brand-deep" aria-hidden />{typeLabel}
      </div>
      {entry.recipe && <RecipeCard recipe={entry.recipe} />}
      {entry.article && <ArticleCard article={entry.article} />}
      {entry.product && <ProductCard product={entry.product} />}
    </li>
  );
}

export function PlaylistsScreen({ slug, playlist, playlists = [] }: { slug?: string; playlist?: PublicPlaylistDetail | null; playlists?: PublicPlaylistSummary[] }) {
  const { getArticleBySlug, getProductBySlug, getRecipeBySlug } = useContent();
  const { isFa } = useLanguage();
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const liveTitle = slug && playlist ? { fa: playlist.titleFa, en: playlist.titleEn } : null;

  useEffect(() => {
    setLiveTabTitle(liveTitle);
    return () => setLiveTabTitle(null);
  }, [liveTitle?.fa, liveTitle?.en]);

  if (slug) {
    if (!playlist) {
      return (
        <div className="flex flex-1 flex-col">
          <Breadcrumbs items={[{ label: isFa ? "مجموعه‌ها" : "Collections", to: "/playlists" }, { label: slug }]} />
          <section className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-4 py-20 text-center sm:px-6">
            <ListVideo className="size-10 text-ink-soft" aria-hidden />
            <h1 className="mt-4 font-display text-2xl font-bold">{isFa ? "این مجموعه در دسترس نیست" : "Collection unavailable"}</h1>
            <Link href="/playlists" className="mt-5 inline-flex min-h-11 items-center gap-2 border-2 border-ink bg-mustard px-4 font-mono text-xs font-bold uppercase text-ink-on-accent shadow-hard-sm hover:bg-amber focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
              {isFa ? "دیدن مجموعه‌ها" : "Browse collections"}<Arrow className="size-4" aria-hidden />
            </Link>
          </section>
        </div>
      );
    }

    const entries: ResolvedEntry[] = playlist.items.flatMap((entry): ResolvedEntry[] => {
      if (entry.kind === "recipe") {
        const recipe = getRecipeBySlug(entry.slug);
        return recipe ? [{ ...entry, recipe }] : [];
      }
      if (entry.kind === "article") {
        const article = getArticleBySlug(entry.slug);
        return article ? [{ ...entry, article }] : [];
      }
      const product = getProductBySlug(entry.slug);
      return product ? [{ ...entry, product }] : [];
    });
    const title = isFa ? playlist.titleFa : playlist.titleEn;
    const description = isFa ? playlist.descriptionFa : playlist.descriptionEn;
    const orderedEntries = [...entries].sort((a, b) => a.position - b.position);
    const grouped = playlist.layout === "grouped";
    const groups = [
      { kind: "recipe" as const, label: isFa ? "دستورها" : "Recipes", items: orderedEntries.filter((entry) => entry.kind === "recipe") },
      { kind: "article" as const, label: isFa ? "مقاله‌ها" : "Articles", items: orderedEntries.filter((entry) => entry.kind === "article") },
      { kind: "product" as const, label: isFa ? "محصولات" : "Products", items: orderedEntries.filter((entry) => entry.kind === "product") },
    ].filter((group) => group.items.length > 0);

    return (
      <div className="flex flex-1 flex-col">
        <Breadcrumbs items={[{ label: isFa ? "مجموعه‌ها" : "Collections", to: "/playlists" }, { label: title }]} />
        <header className="border-b-2 border-ink bg-cream">
          {playlist.coverImage && (
            <div className="mx-auto mt-6 w-full max-w-6xl px-4 sm:px-6 2xl:max-w-[1280px]">
              <div className="max-h-[28rem] overflow-hidden border-2 border-ink shadow-hard-sm">
                <img src={playlist.coverImage} alt={(isFa ? playlist.coverAltFa : playlist.coverAltEn) || title} className="max-h-[28rem] w-full object-cover" />
              </div>
            </div>
          )}
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14 2xl:max-w-[1280px]">
            <p className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-brand-deep"><ListVideo className="size-4" aria-hidden /> BYTE · COLLECTION</p>
            <h1 className="mt-3 max-w-4xl font-display text-3xl font-bold leading-tight sm:text-5xl">{title}</h1>
            {description && <p className="mt-4 max-w-[70ch] text-base leading-8 text-ink-soft sm:text-lg">{description}</p>}
            <p className="mt-5 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              <span dir="ltr">{String(orderedEntries.length).padStart(2, "0")}</span>{" "}{isFa ? "مورد در این مجموعه" : "items in this collection"}
            </p>
          </div>
        </header>

        <section className="flex-1 bg-cream" aria-label={isFa ? "محتوای مجموعه" : "Collection contents"}>
          <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 md:py-10 2xl:max-w-[1280px]">
            {grouped ? groups.map((group) => (
              <section key={group.kind} aria-label={group.label} className="mb-10 last:mb-0">
                <h2 className="mb-5 border-b-2 border-line pb-3 font-display text-2xl font-bold">{group.label}</h2>
                <ol className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
                  {group.items.map((entry, index) => <ContentEntry key={entry.id} entry={entry} index={index} />)}
                </ol>
              </section>
            )) : (
              <ol className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
                {orderedEntries.map((entry, index) => <ContentEntry key={entry.id} entry={entry} index={index} />)}
              </ol>
            )}
          </div>
        </section>
      </div>
    );
  }

  const title = isFa ? "مجموعه‌های BYTE" : "BYTE Collections";
  return (
    <div className="flex flex-1 flex-col">
      <Breadcrumbs items={[{ label: title }]} />
      <header className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14 2xl:max-w-[1280px]">
          <p className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-brand-deep"><ListVideo className="size-4" aria-hidden /> BYTE · CURATED COLLECTIONS</p>
          <h1 className="mt-3 font-display text-4xl font-bold sm:text-5xl">{title}</h1>
          <p className="mt-4 max-w-[70ch] text-base leading-8 text-ink-soft sm:text-lg">
            {isFa ? "دستورها، مقاله‌ها و محصولات را در مجموعه‌های موضوعی دنبال کنید." : "Explore curated collections of recipes, articles, and products."}
          </p>
        </div>
      </header>
      <section className="flex-1 bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 md:py-10 2xl:max-w-[1280px]">
          {playlists.length ? (
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {playlists.map((playlist) => {
                const recipeCount = playlist.recipeCount;
                const articleCount = playlist.articleCount;
                const productCount = playlist.productCount;
                const cardTitle = isFa ? playlist.titleFa : playlist.titleEn;
                return (
                  <li key={playlist.id}>
                    <Link href={`/playlists/${playlist.slug}`} className="group block h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                      <Surface variant="raised" interactive className="flex h-full min-h-52 flex-col overflow-hidden">
                        {playlist.coverImage && <img src={playlist.coverImage} alt={(isFa ? playlist.coverAltFa : playlist.coverAltEn) || cardTitle} loading="lazy" className="h-36 w-full border-b-2 border-ink object-cover" />}
                        <div className="flex flex-1 flex-col p-5">
                          <div className="flex items-center justify-between gap-3">
                            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-brand-deep">BYTE · COLLECTION</span>
                            <Arrow className="size-5 text-brand-deep transition-transform group-hover:-translate-x-1 rtl:group-hover:translate-x-1" aria-hidden />
                          </div>
                          <h2 className="mt-5 font-display text-2xl font-bold leading-snug group-hover:text-brand-deep">{cardTitle}</h2>
                          {(isFa ? playlist.descriptionFa : playlist.descriptionEn) && <p className="mt-2 line-clamp-3 flex-1 leading-7 text-ink-soft">{isFa ? playlist.descriptionFa : playlist.descriptionEn}</p>}
                          <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 border-t-2 border-line pt-3 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                            {recipeCount > 0 && <span className="inline-flex items-center gap-1.5"><ChefHat className="size-4 text-leaf-deep" aria-hidden />{recipeCount} {isFa ? "دستور" : "recipes"}</span>}
                            {articleCount > 0 && <span className="inline-flex items-center gap-1.5"><BookOpenText className="size-4 text-brand-deep" aria-hidden />{articleCount} {isFa ? "مقاله" : "articles"}</span>}
                            {productCount > 0 && <span className="inline-flex items-center gap-1.5"><Package className="size-4 text-mustard" aria-hidden />{productCount} {isFa ? "محصول" : "products"}</span>}
                          </div>
                        </div>
                      </Surface>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Surface variant="dashed" className="flex min-h-64 flex-col items-center justify-center p-8 text-center">
              <ListVideo className="size-9 text-ink-soft" aria-hidden />
              <h2 className="mt-4 font-display text-xl font-bold">{isFa ? "هنوز مجموعه‌ای منتشر نشده" : "No collections published yet"}</h2>
              <p className="mt-2 max-w-[50ch] leading-7 text-ink-soft">{isFa ? "مجموعه‌های موضوعی پس از انتشار از همین‌جا در دسترس خواهند بود." : "Published thematic collections will appear here."}</p>
            </Surface>
          )}
        </div>
      </section>
    </div>
  );
}
