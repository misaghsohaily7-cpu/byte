"use client";

/**
 * Homepage discovery sections appended after the main hero. The spotlight
 * itself lives in HomeScreen; this component renders recent and category
 * discovery lists from server-fetched public data.
 */

import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { RecipeCard } from "@/components/retro/recipe-card";
import { verticalPageHref } from "@/lib/vertical-routes";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { RecipeCardSummary, Vertical } from "@/data/types";

export type ExploreGroup = { vertical: Vertical; recipes: RecipeCardSummary[] };

function SectionHeading({ title }: { title: string }) {
  return (
    <div className="mb-6">
      <h2 className="font-display text-2xl font-bold sm:text-3xl">{title}</h2>
    </div>
  );
}

export function HomeDynamicSections({
  recentRecipes,
  exploreVerticals,
}: {
  recentRecipes: RecipeCardSummary[];
  exploreVerticals: ExploreGroup[];
}) {
  const { t, isFa } = useLanguage();
  const ui = UI.home as Record<string, string>;
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  return (
    <>
      {/* ---------------- recently added (PHASE 1.3) ---------------- */}
      {recentRecipes.length > 0 && (
        <section data-reveal aria-label={isFa ? "تازه اضافه‌شده‌ها" : "Recently Added"} className="border-b-2 border-ink bg-cream">
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
            <SectionHeading title={isFa ? "تازه اضافه‌شده‌ها" : "Recently Added"} />
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {recentRecipes.map((recipe) => (
                <RecipeCard key={recipe.slug} recipe={recipe} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ---------------- explore categories (PHASE 1.3) ---------------- */}
      {exploreVerticals.length > 0 && (
        <section data-reveal aria-label={isFa ? "کاوش دسته‌ها" : "Explore Categories"} className="border-b-2 border-ink bg-surface">
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
            <SectionHeading title={isFa ? "کاوش دسته‌ها" : "Explore Categories"} />
            <Tabs dir={isFa ? "rtl" : "ltr"} defaultValue={exploreVerticals[0].vertical.id}>
              <TabsList
                aria-label={isFa ? "انتخاب ورتیکال برای کاوش دستورها" : "Choose a vertical to explore recipes"}
                className="h-auto w-full max-w-full justify-start gap-1 overflow-x-auto rounded-none border-b-2 border-ink bg-transparent p-0 pb-1"
              >
                {exploreVerticals.map(({ vertical, recipes }) => {
                  const color = getVerticalColor(vertical.color);
                  return (
                    <TabsTrigger
                      key={vertical.id}
                      value={vertical.id}
                      {...color.data}
                      className="min-h-11 min-w-24 flex-none justify-center gap-2 border-2 border-ink bg-surface px-3 py-2 font-body text-sm font-bold text-ink shadow-hard-xs transition-colors data-[state=active]:bg-[var(--vertical-primary)] data-[state=active]:text-[var(--vertical-text)] data-[state=active]:shadow-hard-sm"
                    >
                      <span>{isFa ? vertical.name_fa : vertical.name_en}</span>
                      <span dir="ltr" className="font-mono text-[10px] opacity-75">
                        {recipes.length.toLocaleString(isFa ? "fa-IR" : "en-US")}
                      </span>
                    </TabsTrigger>
                  );
                })}
              </TabsList>

              {exploreVerticals.map(({ vertical, recipes }) => {
                const color = getVerticalColor(vertical.color);
                return (
                  <TabsContent key={vertical.id} value={vertical.id} className="mt-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span aria-hidden {...color.data} className={`inline-block size-3 shrink-0 border-2 border-ink ${color.bg}`} />
                        <div className="min-w-0">
                          <h3 className="font-display text-xl font-bold uppercase">
                            {isFa ? vertical.name_fa : vertical.name_en}
                          </h3>
                          <p className="mt-1 text-xs leading-5 text-ink-soft">
                            {isFa ? vertical.tagline_fa : vertical.tagline_en}
                          </p>
                        </div>
                      </div>
                      <Link
                        href={verticalPageHref(vertical.id)}
                        className="inline-flex min-h-10 shrink-0 items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-widest text-brand-deep"
                      >
                        {t(ui, "explore_vertical")}
                        <Arrow className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                    </div>
                    {recipes.length > 0 ? (
                      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                        {recipes.map((recipe) => <RecipeCard key={recipe.slug} recipe={recipe} />)}
                      </div>
                    ) : (
                      <p className="border-2 border-line bg-surface-dim px-4 py-6 text-sm text-ink-soft">
                        {isFa ? "فعلاً دستوری برای نمایش در این بخش نداریم." : "No recipes to show in this section yet."}
                      </p>
                    )}
                  </TabsContent>
                );
              })}
            </Tabs>
          </div>
        </section>
      )}
    </>
  );
}
