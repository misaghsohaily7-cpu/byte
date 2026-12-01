"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Wrench } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { useContent } from "@/data/client";
import type { RecipeFamily, Variation } from "@/data/types";
import { CALCULATORS } from "@/lib/tools/calculator-registry";
import { ArticleCard } from "@/components/retro/article-card";
import { ProductCard } from "@/components/retro/product-card";
import { RecipeCard } from "@/components/retro/recipe-card";

const MAX_CARDS = 3;

function uniqueInOrder(...groups: Array<string[] | undefined>): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const group of groups) {
    for (const value of group ?? []) {
      const slug = value.trim();
      if (slug && !seen.has(slug)) {
        seen.add(slug);
        ordered.push(slug);
      }
    }
  }
  return ordered;
}

function resolvedUnique<T extends { slug: string }>(items: Array<T | undefined>): T[] {
  const seen = new Set<string>();
  return items.flatMap((item) => {
    if (!item || seen.has(item.slug)) return [];
    seen.add(item.slug);
    return [item];
  });
}

/**
 * Curated related content for a recipe family or one of its variations.
 * Variation links take priority; family links fill the remaining list.
 * The content reader only contains publishable public projections, and the
 * tool filter below independently excludes retired calculators.
 */
export function RecipeRelatedSections({
  recipe,
  variation,
}: {
  recipe: RecipeFamily;
  variation?: Variation;
}) {
  const { isFa } = useLanguage();
  const { getArticleBySlug, getProductBySlug, getRecipeBySlug } = useContent();
  const arrows = isFa ? ArrowLeft : ArrowRight;
  const Arrow = arrows;

  const tools = uniqueInOrder(variation?.related_tool_ids, recipe.related_tool_ids)
    .map((slug) => CALCULATORS.find((tool) => tool.slug === slug && tool.status === "live"))
    .filter((tool): tool is (typeof CALCULATORS)[number] => Boolean(tool));
  const articles = resolvedUnique(
    uniqueInOrder(variation?.related_article_ids, recipe.related_article_ids)
      .map((slug) => getArticleBySlug(slug)),
  );
  const products = resolvedUnique(
    uniqueInOrder(variation?.related_product_ids, recipe.related_product_ids)
      .map((slug) => getProductBySlug(slug))
      .filter((product): product is NonNullable<typeof product> => Boolean(product?.published)),
  );
  const relatedRecipes = resolvedUnique(
    recipe.related_recipe_ids
      .map((slug) => getRecipeBySlug(slug))
      .filter((item): item is RecipeFamily => item !== undefined && item.slug !== recipe.slug),
  );

  const sectionClass = "border-b-2 border-ink bg-cream";
  const containerClass = "mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12";

  return (
    <>
      {tools.length > 0 && (
        <section aria-label={isFa ? "ابزارهای مرتبط" : "Related tools"} className={sectionClass}>
          <div className={containerClass}>
            <SectionHeading title={isFa ? "ابزارهای مرتبط" : "Related tools"} isFa={isFa} />
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {tools.slice(0, MAX_CARDS).map((tool) => (
                <Link
                  key={tool.slug}
                  href={`/tools/${tool.slug}`}
                  className="hover-lift group flex min-h-32 flex-col rounded-base border-2 border-border bg-secondary-background p-4 shadow-shadow transition-colors hover:bg-surface-dim focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  <span className="flex items-center justify-between gap-3">
                    <Wrench className="size-5 text-brand-deep" aria-hidden />
                    <Arrow className="size-4 text-ink-soft transition-transform group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5" aria-hidden />
                  </span>
                  <span className="mt-3 font-display text-lg font-bold leading-snug">
                    {isFa ? tool.nameFa : tool.nameEn}
                  </span>
                  <span className="mt-1 text-sm leading-6 text-ink-soft">
                    {isFa ? tool.descFa : tool.descEn}
                  </span>
                </Link>
              ))}
            </div>
            {tools.length > MAX_CARDS && <SeeAll href="/tools" isFa={isFa} />}
          </div>
        </section>
      )}

      {articles.length > 0 && (
        <section aria-label={isFa ? "مقاله‌های مرتبط" : "Related articles"} className={sectionClass}>
          <div className={containerClass}>
            <SectionHeading title={isFa ? "مقاله‌های مرتبط" : "Related articles"} isFa={isFa} />
            <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {articles.slice(0, MAX_CARDS).map((article) => <ArticleCard key={article.slug} article={article} />)}
            </div>
            {articles.length > MAX_CARDS && <SeeAll href="/log" isFa={isFa} />}
          </div>
        </section>
      )}

      {products.length > 0 && (
        <section aria-label={isFa ? "محصولات مرتبط" : "Related products"} className={sectionClass}>
          <div className={containerClass}>
            <SectionHeading title={isFa ? "محصولات مرتبط" : "Related products"} isFa={isFa} />
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {products.slice(0, MAX_CARDS).map((product) => <ProductCard key={product.slug} product={product} />)}
            </div>
            {products.length > MAX_CARDS && <SeeAll href="/shop" isFa={isFa} />}
          </div>
        </section>
      )}

      {relatedRecipes.length > 0 && (
        <section aria-label={isFa ? "دستورهای مرتبط" : "Related recipes"} className={sectionClass}>
          <div className={containerClass}>
            <SectionHeading title={isFa ? "دستورهای مرتبط" : "Related recipes"} isFa={isFa} />
            <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {relatedRecipes.slice(0, MAX_CARDS).map((item) => <RecipeCard key={item.slug} recipe={item} />)}
            </div>
            {relatedRecipes.length > MAX_CARDS && <SeeAll href="/recipes" isFa={isFa} />}
          </div>
        </section>
      )}
    </>
  );
}

function SectionHeading({ title, isFa }: { title: string; isFa: boolean }) {
  return (
    <div className="flex items-end justify-between gap-4 border-b-2 border-line pb-3">
      <h2 className="font-display text-xl font-bold sm:text-2xl">{title}</h2>
      <span dir="ltr" className="font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-ink-soft">
        {isFa ? "BYTE · انتخاب سردبیر" : "BYTE · EDITOR PICKS"}
      </span>
    </div>
  );
}

function SeeAll({ href, isFa }: { href: string; isFa: boolean }) {
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  return (
    <div className="mt-5 flex justify-end">
      <Link href={href} className="pressable-sm inline-flex min-h-10 items-center gap-2 rounded-base border-2 border-border bg-secondary-background px-3 font-mono text-xs font-bold shadow-hard-xs hover:bg-mustard hover:text-ink-on-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
        {isFa ? "دیدن همه" : "View all"}<Arrow className="size-3.5" aria-hidden />
      </Link>
    </div>
  );
}
