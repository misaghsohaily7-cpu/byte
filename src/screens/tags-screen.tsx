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
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";
import { RecipeCard } from "@/components/retro/recipe-card";
import { ArticleCard } from "@/components/retro/article-card";
import { ProductCard } from "@/components/retro/product-card";
import { CatalogPagination } from "@/components/layout/catalog-pagination";
import { DEFAULT_CATALOG_PAGE_SIZE, paginateCatalog } from "@/lib/catalog-pagination";
import { Surface } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

export function TagsScreen({ slug }: { slug: string }) {
  const { getTagBySlug, getTaggables } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.tags as Record<string, string>;
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();
  const sharedPageSize = searchParams.get("pageSize");

  const tag = getTagBySlug(slug);
  const taggables = tag
    ? getTaggables(slug)
    : { recipes: [], articles: [], products: [] };
  const label = tag ? (isFa ? tag.name_fa : tag.name_en) : (slug ?? "");

  function sectionPagination<T>(items: readonly T[], pageParam: string, anchor: string) {
    const page = paginateCatalog(items, searchParams.get(pageParam), sharedPageSize);
    const pageHref = (nextPage: number, nextPageSize = page.pageSize) => {
      const next = new URLSearchParams(searchKey);
      if (nextPage > 1) next.set(pageParam, String(nextPage));
      else next.delete(pageParam);
      if (nextPageSize !== DEFAULT_CATALOG_PAGE_SIZE) next.set("pageSize", String(nextPageSize));
      else next.delete("pageSize");
      const query = next.toString();
      return `${pathname}${query ? `?${query}` : ""}#${anchor}`;
    };
    const setPageSize = (size: number) => {
      const next = new URLSearchParams(searchKey);
      ["recipePage", "articlePage", "productPage"].forEach((key) => next.delete(key));
      if (size !== DEFAULT_CATALOG_PAGE_SIZE) next.set("pageSize", String(size));
      else next.delete("pageSize");
      const query = next.toString();
      router.push(`${pathname}${query ? `?${query}` : ""}#${anchor}`);
    };
    return { ...page, pageHref, setPageSize };
  }

  const recipePagination = sectionPagination(taggables.recipes, "recipePage", "tag-recipes");
  const articlePagination = sectionPagination(taggables.articles, "articlePage", "tag-articles");
  const productPagination = sectionPagination(taggables.products, "productPage", "tag-products");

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
        <RetroButton asChild tone="primary" className="mt-8 font-mono text-xs">
          <Link href="/tags">{t(ui, "browse")}</Link>
        </RetroButton>
      </div>
    );
  }

  const groups = [
    { key: "recipes" as const, title: t(ui, "recipes"), count: taggables.recipes.length },
    { key: "notes" as const, title: t(ui, "notes"), count: taggables.articles.length },
    { key: "pantry" as const, title: t(ui, "pantry"), count: taggables.products.length },
  ];
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const visibleGroups = groups.filter((group) => group.count > 0);

  return (
    <div className="flex flex-1 flex-col">
      <Breadcrumbs
        items={[{ label: t(ui, "title") }, { label: `#${label}` }]}
      />

      {/* ---------------- hero ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]" dir="ltr">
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
                <span dir="ltr">{pad2(g.count)}</span>
                {g.title}
              </span>
            ))}
          </div>

          {taggables.articles.length > 0 && (
            <RetroButton asChild tone="ghost" className="mt-6 font-mono text-xs">
              <Link href={`/log?tag=${encodeURIComponent(tag.slug)}`}>
                {t(ui, "in_log")}
                <Arrow className="h-4 w-4" aria-hidden />
              </Link>
            </RetroButton>
          )}
        </div>
      </section>

      {/* ---------------- content groups ---------------- */}
      {visibleGroups.length > 0 ? visibleGroups.map((g, gi) => {
        const pagination = g.key === "recipes" ? recipePagination : g.key === "notes" ? articlePagination : productPagination;
        return (
          <section
            key={g.key}
            id={g.key === "recipes" ? "tag-recipes" : g.key === "notes" ? "tag-articles" : "tag-products"}
            aria-label={g.title}
            className={cn("border-b-2 border-ink", gi % 2 === 0 ? "bg-surface" : "bg-cream")}
          >
            <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]" dir="ltr">
                {`${g.key.toUpperCase()}.SYS`}
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">{g.title}</h2>
              <CatalogPagination pagination={pagination} showPageSize={gi === 0} sticky={false} />
              <div className="mt-6 grid min-w-0 grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {g.key === "recipes" && recipePagination.items.map((recipe) => <RecipeCard key={recipe.slug} recipe={recipe} />)}
                {g.key === "notes" && articlePagination.items.map((article) => <ArticleCard key={article.slug} article={article} />)}
                {g.key === "pantry" && productPagination.items.map((product) => <ProductCard key={product.slug} product={product} />)}
              </div>
              <CatalogPagination pagination={pagination} showPageSize={false} sticky={false} />
            </div>
          </section>
        );
      }) : (
        <section className="bg-cream px-4 py-8 sm:px-6" aria-label={t(ui, "title")}>
          <div className="mx-auto max-w-6xl">
            <Surface variant="dashed" className="flex min-h-64 flex-col items-center justify-center p-6 text-center sm:p-10">
              <PixelCrumb size={88} />
              <h2 className="mt-4 max-w-[45ch] font-display text-xl font-bold leading-relaxed">{t(ui, "no_content")}</h2>
              <RetroButton asChild tone="secondary" className="mt-5">
                <Link href="/tags">{t(ui, "browse")}</Link>
              </RetroButton>
            </Surface>
          </div>
        </section>
      )}
    </div>
  );
}
