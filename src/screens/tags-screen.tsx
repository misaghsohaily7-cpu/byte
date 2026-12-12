"use client";

/**
 * /tags/:slug — aggregated page for ONE registry tag (CHANGE 1).
 * Three published-only sections: RECIPES · LOG NOTES · PANTRY.
 * Terminal hero: TAG.SYS kicker, #name, slug badge, live usage counters,
 * cross-link into the /log tag filter.
 * Page-level metadata + the CollectionPage/ItemList JSON-LD are rendered
 * server-side by src/app/tags/[slug]/page.tsx (R2 Batch B SSR migration).
 */

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { setLiveTabTitle } from "@/components/system/tab-title";
import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import { TAG_GROUPS } from "@/lib/tag-groups";
import { suggestRelatedTags, suggestToolsForContext } from "@/lib/content-graph";
import { PageHero } from "@/components/layout/page-hero";
import { PageSection, SectionHeader } from "@/components/layout/page-section";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RecipeCard } from "@/components/retro/recipe-card";
import { ArticleCard } from "@/components/retro/article-card";
import { ProductCard } from "@/components/retro/product-card";
import { RelatedToolsSection } from "@/components/retro/related-tools-section";
import { TagChip } from "@/components/retro/tag-chip";
import { CatalogPagination } from "@/components/layout/catalog-pagination";
import { DEFAULT_CATALOG_PAGE_SIZE, paginateCatalog } from "@/lib/catalog-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";

export function TagsScreen({ slug }: { slug: string }) {
  const content = useContent();
  const { getTagBySlug, getTaggables } = content;
  const { t, isFa } = useLanguage();
  const ui = UI.tags as Record<string, string>;
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();
  const sharedPageSize = searchParams.get("page-size") ?? searchParams.get("pageSize");

  const tag = getTagBySlug(slug);
  const taggables = tag
    ? getTaggables(slug)
    : { recipes: [], articles: [], products: [] };
  const label = tag ? (isFa ? tag.name_fa : tag.name_en) : (slug ?? "");

  const videoItems = taggables.articles.filter((a) => a.tags.includes("video"));
  const noteItems = taggables.articles.filter((a) => !a.tags.includes("video"));

  const allRecipes = typeof content.getRecipes === "function" ? content.getRecipes() : [];
  const allArticles = typeof content.getArticles === "function" ? content.getArticles() : [];
  const allProducts = typeof content.getProducts === "function" ? content.getProducts() : [];
  const allTags = typeof content.getTags === "function" ? content.getTags() : [];

  const relatedTags = tag
    ? suggestRelatedTags({
        slug: tag.slug,
        recipes: allRecipes,
        articles: allArticles,
        products: allProducts,
        allTags,
        max: 10,
      })
    : [];

  const verticalCounts = new Map<string, number>();
  for (const item of [...taggables.recipes, ...taggables.articles, ...taggables.products]) {
    if (item.vertical) {
      verticalCounts.set(item.vertical, (verticalCounts.get(item.vertical) ?? 0) + 1);
    }
  }
  const topVertical = [...verticalCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const suggestedToolSlugs = topVertical
    ? suggestToolsForContext({ vertical: topVertical, max: 3 }).map((tool) => tool.slug)
    : [];

  const tagGroup = tag?.group
    ? TAG_GROUPS.find((g) => g.value === tag.group)
    : undefined;

  function sectionPagination<T>(
    items: readonly T[],
    pageParam: string,
    legacyPageParam: string,
    anchor: string,
  ) {
    const page = paginateCatalog(
      items,
      searchParams.get(pageParam) ?? searchParams.get(legacyPageParam),
      sharedPageSize,
    );
    const pageHref = (nextPage: number, nextPageSize = page.pageSize) => {
      const next = new URLSearchParams(searchKey);
      next.delete(legacyPageParam);
      next.delete("pageSize");
      if (nextPage > 1) next.set(pageParam, String(nextPage));
      else next.delete(pageParam);
      if (nextPageSize !== DEFAULT_CATALOG_PAGE_SIZE) next.set("page-size", String(nextPageSize));
      else next.delete("page-size");
      const query = next.toString();
      return `${pathname}${query ? `?${query}` : ""}#${anchor}`;
    };
    const setPageSize = (size: number) => {
      const next = new URLSearchParams(searchKey);
      [
        "recipe-page",
        "video-page",
        "article-page",
        "product-page",
        "page-size",
        "recipePage",
        "articlePage",
        "productPage",
        "pageSize",
      ].forEach((key) => next.delete(key));
      if (size !== DEFAULT_CATALOG_PAGE_SIZE) next.set("page-size", String(size));
      else next.delete("page-size");
      const query = next.toString();
      router.push(`${pathname}${query ? `?${query}` : ""}#${anchor}`);
    };
    return { ...page, pageHref, setPageSize };
  }

  const recipePagination = sectionPagination(taggables.recipes, "recipe-page", "recipePage", "tag-recipes");
  const videoPagination = sectionPagination(videoItems, "video-page", "videoPage", "tag-videos");
  const articlePagination = sectionPagination(noteItems, "article-page", "articlePage", "tag-articles");
  const productPagination = sectionPagination(taggables.products, "product-page", "productPage", "tag-products");

  /* live tab title — flips with the language toggle (server metadata stays FA) */
  useEffect(() => {
    const tg = getTagBySlug(slug);
    setLiveTabTitle(tg ? { fa: `#${tg.name_fa}`, en: `#${tg.name_en}` } : null);
    return () => setLiveTabTitle(null);
  }, [slug, getTagBySlug]);


  /* ---------------- not found: CRUMB state ---------------- */
  if (!tag) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center bg-cream px-6 py-24 text-center">
        <PixelCrumb size={120} />
        <h1 className="mt-6 max-w-[40ch] font-display text-2xl font-bold">
          {t(ui, "not_found")}
        </h1>
        <p className="mt-2 font-pixel text-[9px] tracking-widest text-ink-soft">ERR_NO_TAG</p>
        <Button asChild className="mt-8 text-xs">
          <Link href="/tags">{t(ui, "browse")}</Link>
        </Button>
      </div>
    );
  }

  const groups = [
    { key: "recipes" as const, title: t(ui, "recipes"), count: taggables.recipes.length },
    { key: "videos" as const, title: isFa ? "ویدیوها" : "Videos", count: videoItems.length },
    { key: "notes" as const, title: t(ui, "notes"), count: noteItems.length },
    { key: "pantry" as const, title: t(ui, "pantry"), count: taggables.products.length },
  ];
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const visibleGroups = groups.filter((group) => group.count > 0);

  return (
    <div className="flex flex-1 flex-col bg-cream">
      <PageHero
        breadcrumbs={[{ label: t(ui, "title"), to: "/tags" }, { label: `#${label}` }]}
        kicker={ui.kicker}
        title={
          <span className="inline-flex flex-wrap items-center gap-3">
            <span>#{label}</span>
            {tagGroup && (
              <Link href={`/tags?group=${encodeURIComponent(tagGroup.value)}`}>
                <Badge variant="mustard" className="text-[11px] font-bold">
                  {isFa ? tagGroup.nameFa : tagGroup.nameEn}
                </Badge>
              </Link>
            )}
            <Badge variant="outline" className="text-[11px] font-bold tracking-widest text-ink-soft" dir="ltr">
              {tag.slug}
            </Badge>
          </span>
        }
        description={t(ui, "sub")}
      >
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[11px] font-bold uppercase tracking-widest text-ink-soft">
          {groups.map((g) => (
            <span key={g.key} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="inline-block h-2 w-2 bg-brand" />
              <span dir="ltr">{pad2(g.count)}</span>
              {g.title}
            </span>
          ))}
        </div>

        {(taggables.recipes.length > 0 || (videoItems.length > 0 && tag.slug !== "video") || noteItems.length > 0) && (
          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            {taggables.recipes.length > 0 && (
              <Button asChild variant="outline" size="sm" className="text-xs">
                <Link href={`/recipes?tag=${encodeURIComponent(tag.slug)}`}>
                  {isFa ? `مشاهده در دستورها (${pad2(taggables.recipes.length)})` : `In recipes (${taggables.recipes.length})`}
                  <Arrow className="h-4 w-4" aria-hidden />
                </Link>
              </Button>
            )}
            {videoItems.length > 0 && tag.slug !== "video" && (
              <Button asChild variant="outline" size="sm" className="text-xs">
                <Link href={`/videos?tag=${encodeURIComponent(tag.slug)}`}>
                  {isFa ? `مشاهده در ویدیوها (${pad2(videoItems.length)})` : `In videos (${videoItems.length})`}
                  <Arrow className="h-4 w-4" aria-hidden />
                </Link>
              </Button>
            )}
            {noteItems.length > 0 && (
              <Button asChild variant="outline" size="sm" className="text-xs">
                <Link href={`/log?tag=${encodeURIComponent(tag.slug)}`}>
                  {t(ui, "in_log")}
                  <Arrow className="h-4 w-4" aria-hidden />
                </Link>
              </Button>
            )}
          </div>
        )}

        {relatedTags.length > 0 && (
          <div className="mt-6 border-t border-line/70 pt-4">
            <p className="mb-2.5 font-body text-xs font-bold text-ink-soft">
              {isFa ? "برچسب‌های مرتبط در موتور موضوعی بایت:" : "Connected tags:"}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {relatedTags.map((rt) => (
                <TagChip key={rt.slug} slug={rt.slug} />
              ))}
            </div>
          </div>
        )}
      </PageHero>

      {/* ---------------- content groups ---------------- */}
      {visibleGroups.length > 0 ? visibleGroups.map((g, gi) => {
        const pagination =
          g.key === "recipes"
            ? recipePagination
            : g.key === "videos"
              ? videoPagination
              : g.key === "notes"
                ? articlePagination
                : productPagination;
        const sectionId =
          g.key === "recipes"
            ? "tag-recipes"
            : g.key === "videos"
              ? "tag-videos"
              : g.key === "notes"
                ? "tag-articles"
                : "tag-products";
        return (
          <PageSection
            key={g.key}
            id={sectionId}
            tone={gi % 2 === 0 ? "surface" : "cream"}
            ariaLabel={g.title}
            className="scroll-mt-24"
          >
            <SectionHeader kicker={`${g.key.toUpperCase()}.SYS`} title={g.title} className="mb-4" />
            <CatalogPagination pagination={pagination} showPageSize={gi === 0} sticky={false} />
            <div className="mt-6 grid min-w-0 grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {g.key === "recipes" && recipePagination.items.map((recipe) => <RecipeCard key={recipe.slug} recipe={recipe} />)}
              {g.key === "videos" && videoPagination.items.map((article) => <ArticleCard key={article.slug} article={article} />)}
              {g.key === "notes" && articlePagination.items.map((article) => <ArticleCard key={article.slug} article={article} />)}
              {g.key === "pantry" && productPagination.items.map((product) => <ProductCard key={product.slug} product={product} />)}
            </div>
            <CatalogPagination pagination={pagination} showPageSize={false} sticky={false} />
          </PageSection>
        );
      }) : (
        <PageSection tone="cream" border="none" ariaLabel={t(ui, "title")}>
          <Surface variant="dashed" className="flex min-h-64 flex-col items-center justify-center p-6 text-center sm:p-10">
            <PixelCrumb size={88} />
            <h2 className="mt-4 max-w-[45ch] font-display text-xl font-bold leading-relaxed">{t(ui, "no_content")}</h2>
            <Button asChild variant="outline" className="mt-5">
              <Link href="/tags">{t(ui, "browse")}</Link>
            </Button>
          </Surface>
        </PageSection>
      )}

      {suggestedToolSlugs.length > 0 && (
        <RelatedToolsSection toolSlugs={suggestedToolSlugs} surface="cream" />
      )}
    </div>
  );
}
