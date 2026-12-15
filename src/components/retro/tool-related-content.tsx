"use client";

import { useLanguage } from "@/context/language-context";
import type { Article, RecipeFamily } from "@/data/types";
import type { PublicPlaylistSummary } from "@/lib/repositories/playlists";
import { SectionActionLink } from "@/components/retro/action-link";
import { ArticleCard } from "@/components/retro/article-card";
import { RecipeCard } from "@/components/retro/recipe-card";
import { RelatedPlaylistsSection } from "@/components/retro/related-playlists-section";

export function ToolRelatedContent({
  recipes,
  articles,
  playlists,
}: {
  recipes: readonly RecipeFamily[];
  articles: readonly Article[];
  playlists: readonly PublicPlaylistSummary[];
}) {
  const { isFa } = useLanguage();

  if (recipes.length === 0 && articles.length === 0 && playlists.length === 0) {
    return null;
  }

  return (
    <div className="no-print">
      {recipes.length > 0 && (
        <section
          aria-label={isFa ? "دستورپخت‌های مرتبط با این ابزار" : "Recipes using this tool"}
          className="border-t-2 border-border bg-cream"
        >
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-line pb-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-brand-deep">
                  BYTE · RECIPES
                </p>
                <h2 className="mt-1 font-display text-xl font-bold sm:text-2xl">
                  {isFa ? "دستورپخت‌های پیشنهادی برای این ابزار" : "Recommended Recipes for This Tool"}
                </h2>
              </div>
              <SectionActionLink
                href="/recipes"
                label={isFa ? "مرور همهٔ دستورها" : "Browse all recipes"}
                isFa={isFa}
                intent="browse-all"
                size="sm"
              />
            </div>
            <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {recipes.map((recipe) => (
                <RecipeCard key={recipe.slug} recipe={recipe} />
              ))}
            </div>
          </div>
        </section>
      )}

      {articles.length > 0 && (
        <section
          aria-label={isFa ? "مقاله‌های علمی مرتبط با این ابزار" : "Articles related to this tool"}
          className="border-t-2 border-border bg-surface-dim"
        >
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-line pb-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-brand-deep">
                  {isFa ? "مجله بایت" : "BYTE · LOG"}
                </p>
                <h2 className="mt-1 font-display text-xl font-bold sm:text-2xl">
                  {isFa ? "مقاله‌ها و نکات فنی مرتبط" : "Related Reading & Lab Notes"}
                </h2>
              </div>
              <SectionActionLink
                href="/log"
                label={isFa ? "همهٔ مقاله‌ها" : "All articles"}
                isFa={isFa}
                intent="browse-all"
                size="sm"
              />
            </div>
            <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {articles.map((article) => (
                <ArticleCard key={article.slug} article={article} />
              ))}
            </div>
          </div>
        </section>
      )}

      <RelatedPlaylistsSection playlists={playlists} variant="tool" surface="surface" />
    </div>
  );
}
