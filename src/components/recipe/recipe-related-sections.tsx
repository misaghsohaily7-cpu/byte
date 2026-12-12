"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, ShoppingBag } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { useOptionalCart } from "@/context/cart-context";
import { useContent } from "@/data/client";
import type { RecipeFamily, Variation } from "@/data/types";
import { ArticleCard } from "@/components/retro/article-card";
import { ProductCard } from "@/components/retro/product-card";
import { RecipeCard } from "@/components/retro/recipe-card";
import { RelatedPlaylistsSection } from "@/components/retro/related-playlists-section";
import { RelatedToolsSection } from "@/components/retro/related-tools-section";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  suggestArticlesForRecipe,
  suggestProductsForContent,
  suggestRecipesForRecipe,
  suggestToolsForContext,
} from "@/lib/content-graph";
import type { PublicPlaylistSummary } from "@/lib/repositories/playlists";
import { isPurchasableProduct } from "@/lib/shop-recommendations";
import { toPersianDigits } from "@/lib/design/numbers";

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
  memberPlaylists = [],
}: {
  recipe: RecipeFamily;
  variation?: Variation;
  memberPlaylists?: PublicPlaylistSummary[];
}) {
  const { isFa } = useLanguage();
  const cart = useOptionalCart();
  const { toast } = useToast();
  const content = useContent();
  const { getProductBySlug, getRecipeBySlug } = content;
  const allArticles = typeof content.getArticles === "function" ? content.getArticles() : [];
  const allProducts = typeof content.getProducts === "function" ? content.getProducts() : [];
  const allRecipes = typeof content.getRecipes === "function" ? content.getRecipes() : [];

  const articles = allArticles.length > 0
    ? suggestArticlesForRecipe({ recipe, variation, allArticles, max: MAX_CARDS + 1 })
    : resolvedUnique(
        uniqueInOrder(variation?.related_article_ids, recipe.related_article_ids)
          .map((slug) => content.getArticleBySlug(slug)),
      );
  const suggestedToolSlugs = suggestToolsForContext({
    explicitToolSlugs: variation?.related_tool_ids,
    fallbackToolSlugs: recipe.related_tool_ids,
    vertical: recipe.vertical,
    max: MAX_CARDS,
  }).map((tool) => tool.slug);
  const explicitProductSlugs = uniqueInOrder(variation?.related_product_ids, recipe.related_product_ids);
  const products = allProducts.length > 0
    ? suggestProductsForContent({
        explicitProductSlugs,
        tags: recipe.tags,
        vertical: recipe.vertical,
        allProducts,
        max: MAX_CARDS + 1,
      })
    : resolvedUnique(
        explicitProductSlugs
          .map((slug) => getProductBySlug(slug))
          .filter((product): product is NonNullable<typeof product> => Boolean(product?.published)),
      );
  const kitProducts = products.filter(isPurchasableProduct);
  const addAllRecipeGear = () => {
    if (!cart || kitProducts.length === 0) return;
    for (const item of kitProducts) {
      cart.add(item.slug, 1, item.price_toman!);
    }
    toast({
      title: isFa ? "تجهیزات دستور به سبد خرید اضافه شد" : "Recipe gear added to cart",
      description: isFa
        ? `${toPersianDigits(String(kitProducts.length))} محصول موجود به سبد خرید شما افزوده شد.`
        : `Added ${kitProducts.length} in-stock products to your cart.`,
    });
  };
  const relatedRecipes = allRecipes.length > 0
    ? suggestRecipesForRecipe({ recipe, allRecipes, max: MAX_CARDS + 1 })
    : resolvedUnique(
        recipe.related_recipe_ids
          .map((slug) => getRecipeBySlug(slug))
          .filter((item): item is RecipeFamily => item !== undefined && item.slug !== recipe.slug),
      );

  const articlesHeading = isFa ? "مقاله‌های مرتبط" : "Related articles";

  const sectionClass = "border-t border-line/70 bg-cream";
  const containerClass = "mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12";

  return (
    <>
      <RelatedPlaylistsSection playlists={memberPlaylists} variant="recipe" surface="surface" />

      <RelatedToolsSection
        toolSlugs={suggestedToolSlugs}
        surface="cream"
      />

      {articles.length > 0 && (
        <section aria-label={articlesHeading} className={sectionClass}>
          <div className={containerClass}>
            <SectionHeading title={articlesHeading} isFa={isFa} />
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
            {kitProducts.length >= 2 && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-base border-2 border-border bg-surface p-3.5 shadow-hard-xs">
                <p className="font-body text-xs font-semibold text-ink sm:text-sm">
                  {isFa
                    ? `سفارش یکجای تجهیزات این دستور (${toPersianDigits(String(kitProducts.length))} قلم موجود)`
                    : `Shop all recipe gear (${kitProducts.length} in-stock items)`}
                </p>
                <Button
                  type="button"
                  variant="mustard"
                  size="sm"
                  disabled={!cart}
                  onClick={addAllRecipeGear}
                  className="gap-1.5 font-body text-xs font-bold"
                >
                  <ShoppingBag className="size-3.5" aria-hidden />
                  {isFa ? "افزودن همه تجهیزات به سبد" : "Add all recipe gear to cart"}
                </Button>
              </div>
            )}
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
