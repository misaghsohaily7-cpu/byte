"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpenText, ChefHat, ListVideo, Package, ShoppingBag } from "lucide-react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PageHero } from "@/components/layout/page-hero";
import { ArticleCard } from "@/components/retro/article-card";
import { ProductCard } from "@/components/retro/product-card";
import { RecipeCard } from "@/components/retro/recipe-card";
import { RelatedPlaylistsSection } from "@/components/retro/related-playlists-section";
import { RelatedToolsSection } from "@/components/retro/related-tools-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { useOptionalCart } from "@/context/cart-context";
import { useLanguage } from "@/context/language-context";
import { useEffect, useState } from "react";
import { setLiveTabTitle } from "@/components/system/tab-title";
import { useToast } from "@/hooks/use-toast";
import { useContent, type Article, type Product, type RecipeFamily } from "@/data/client";
import { suggestToolsForContext } from "@/lib/content-graph";
import type { PublicPlaylistDetail, PublicPlaylistSummary } from "@/lib/repositories/playlists";

type ResolvedEntry = {
  id: string;
  position: number;
  kind: "recipe" | "article" | "product";
  noteFa: string | null;
  noteEn: string | null;
  badgeFa: string | null;
  badgeEn: string | null;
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
  const badgeLabel = (isFa ? entry.badgeFa : entry.badgeEn)?.trim() || "";
  const noteText = (isFa ? entry.noteFa : entry.noteEn)?.trim() || "";
  return (
    <li className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
        <Badge variant="mustard" className="inline-flex size-7 items-center justify-center p-0" dir="ltr">{String(index + 1).padStart(2, "0")}</Badge>
        <Icon className="size-4 text-brand-deep" aria-hidden />
        <span>{typeLabel}</span>
        {badgeLabel && (
          <Badge variant="outline" className="ms-auto bg-surface px-2 py-0.5 text-[10px] font-semibold tracking-normal text-ink">
            {badgeLabel}
          </Badge>
        )}
      </div>
      {entry.recipe && <RecipeCard recipe={entry.recipe} />}
      {entry.article && <ArticleCard article={entry.article} />}
      {entry.product && <ProductCard product={entry.product} />}
      {noteText && (
        <p className="mt-2.5 border-s-2 border-mustard ps-3 text-sm leading-6 text-ink-soft">
          {noteText}
        </p>
      )}
    </li>
  );
}

export function PlaylistsScreen({
  slug,
  playlist,
  playlists = [],
  relatedPlaylists = [],
}: {
  slug?: string;
  playlist?: PublicPlaylistDetail | null;
  playlists?: PublicPlaylistSummary[];
  relatedPlaylists?: PublicPlaylistSummary[];
}) {
  const { getArticleBySlug, getProductBySlug, getRecipeBySlug } = useContent();
  const { isFa } = useLanguage();
  const cart = useOptionalCart();
  const { toast } = useToast();
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const [kindFilter, setKindFilter] = useState<"all" | "recipe" | "article" | "product" | "mixed">("all");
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
            <Button asChild variant="mustard" className="mt-5 text-xs">
              <Link href="/playlists">
                {isFa ? "دیدن مجموعه‌ها" : "Browse collections"}<Arrow className="size-4" aria-hidden />
              </Link>
            </Button>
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
    const kitProducts = orderedEntries
      .map((entry) => entry.product)
      .filter((p): p is Product =>
        Boolean(p && p.in_stock && p.price_toman && /^[1-9][0-9]{0,14}$/.test(p.price_toman)),
      );
    const addFullKit = () => {
      if (!cart || kitProducts.length === 0) return;
      for (const product of kitProducts) {
        cart.add(product.slug, 1, product.price_toman!);
      }
      toast({
        title: isFa ? "همه محصولات کیت به سبد اضافه شدند" : "Full kit added to cart",
        description: isFa
          ? `${kitProducts.length} محصول موجود به سبد خرید شما اضافه شد.`
          : `Added ${kitProducts.length} in-stock kit items to your cart.`,
      });
    };

    return (
      <div className="flex flex-1 flex-col">
        <Breadcrumbs items={[{ label: isFa ? "مجموعه‌ها" : "Collections", to: "/playlists" }, { label: title }]} />
        <header className="border-b-2 border-border bg-cream">
          {playlist.coverImage && (
            <div className="mx-auto mt-6 w-full max-w-6xl px-4 sm:px-6 2xl:max-w-[1280px]">
              <div className="max-h-[28rem] overflow-hidden rounded-base border-2 border-border shadow-hard-sm">
                <img src={playlist.coverImage} alt={(isFa ? playlist.coverAltFa : playlist.coverAltEn) || title} width={1200} height={675} fetchPriority="high" loading="eager" className="h-auto max-h-[28rem] w-full object-cover" />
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
            {kitProducts.length >= 2 && (
              <Surface variant="flat" className="mb-8 flex flex-wrap items-center justify-between gap-4 bg-surface p-4 sm:p-5">
                <div className="space-y-1">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-brand-deep">
                    BYTE · SHOPPABLE KIT
                  </p>
                  <p className="font-display text-lg font-bold">
                    {isFa
                      ? `تهیه یکجای کیت (${kitProducts.length} محصول موجود)`
                      : `Shop the full kit (${kitProducts.length} in-stock items)`}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="mustard"
                  size="sm"
                  disabled={!cart}
                  onClick={addFullKit}
                  className="gap-2 font-mono text-xs font-bold"
                >
                  <ShoppingBag className="size-4" aria-hidden />
                  {isFa ? "افزودن کل کیت به سبد خرید" : "Add full kit to cart"}
                </Button>
              </Surface>
            )}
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

        <RelatedToolsSection
          toolSlugs={playlist.relatedToolIds}
          fallbackToolSlugs={orderedEntries.flatMap((entry) => {
            if (entry.recipe) {
              return suggestToolsForContext({
                explicitToolSlugs: entry.recipe.related_tool_ids,
                vertical: entry.recipe.vertical,
                max: 2,
              }).map((tool) => tool.slug);
            }
            if (entry.article) {
              return suggestToolsForContext({
                explicitToolSlugs: entry.article.related_tool_ids,
                vertical: entry.article.vertical,
                max: 2,
              }).map((tool) => tool.slug);
            }
            return [];
          })}
          maxCards={3}
          surface="surface"
        />

        <RelatedPlaylistsSection playlists={relatedPlaylists} variant="playlist" surface="cream" />
      </div>
    );
  }

  const title = isFa ? "مجموعه‌های BYTE" : "BYTE Collections";
  const presentKinds = Array.from(new Set(playlists.map((p) => p.kind)));
  const visiblePlaylists = kindFilter === "all"
    ? playlists
    : playlists.filter((p) => p.kind === kindFilter);
  const kindLabels: Record<"all" | "recipe" | "article" | "product" | "mixed", string> = {
    all: isFa ? "همه" : "All",
    recipe: isFa ? "دستورها" : "Recipes",
    article: isFa ? "مقاله‌ها" : "Articles",
    product: isFa ? "محصولات" : "Products",
    mixed: isFa ? "ترکیبی" : "Mixed",
  };
  return (
    <div className="flex flex-1 flex-col">
      <PageHero
        breadcrumbs={[{ label: title }]}
        kicker="BYTE · CURATED COLLECTIONS"
        className="[&>div]:2xl:max-w-[1280px]"
        title={title}
        description={isFa ? "دستورها، مقاله‌ها و محصولات را در مجموعه‌های موضوعی دنبال کنید." : "Explore curated collections of recipes, articles, and products."}
      />
      <section className="flex-1 bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 md:py-10 2xl:max-w-[1280px]">
          {presentKinds.length >= 2 && (
            <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label={isFa ? "فیلتر نوع مجموعه" : "Filter collection kind"}>
              {(["all", ...presentKinds] as const).map((kindKey) => {
                const active = kindFilter === kindKey;
                return (
                  <Button
                    key={kindKey}
                    type="button"
                    size="sm"
                    variant={active ? "ink" : "outline"}
                    aria-pressed={active}
                    onClick={() => setKindFilter(kindKey)}
                    className="min-h-9 px-3 text-xs font-bold"
                  >
                    {kindLabels[kindKey]}
                  </Button>
                );
              })}
            </div>
          )}
          {visiblePlaylists.length ? (
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {visiblePlaylists.map((playlist) => {
                const recipeCount = playlist.recipeCount;
                const articleCount = playlist.articleCount;
                const productCount = playlist.productCount;
                const cardTitle = isFa ? playlist.titleFa : playlist.titleEn;
                return (
                  <li key={playlist.id}>
                    <Link href={`/playlists/${playlist.slug}`} className="group block h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                      <Surface variant="raised" interactive className="flex h-full min-h-52 flex-col overflow-hidden">
                        {playlist.coverImage && <img src={playlist.coverImage} alt={(isFa ? playlist.coverAltFa : playlist.coverAltEn) || cardTitle} width={800} height={450} loading="lazy" decoding="async" className="h-36 w-full border-b-2 border-border object-cover" />}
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
