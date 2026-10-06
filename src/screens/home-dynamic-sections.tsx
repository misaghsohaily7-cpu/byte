"use client";

/**
 * PHASE 1.3 — homepage dynamic sections, APPENDED below the static
 * HomeScreen (existing home layout untouched). The server page fetches
 * the data (revalidate: 60) and passes it down; the sections render
 * server-side HTML and hydrate for the language toggle. Each section is
 * skipped entirely when its data is empty (graceful fallback).
 */

import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { RecipeCard } from "@/components/retro/recipe-card";
import type { RecipeFamily, Vertical } from "@/data/types";

export type ExploreGroup = { vertical: Vertical; recipes: RecipeFamily[] };

function SectionHeading({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div className="mb-6">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
        {kicker}
      </p>
      <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">{title}</h2>
    </div>
  );
}

export function HomeDynamicSections({
  featuredRecipes,
  recentRecipes,
  exploreVerticals,
}: {
  featuredRecipes: RecipeFamily[];
  recentRecipes: RecipeFamily[];
  exploreVerticals: ExploreGroup[];
}) {
  const { t, isFa } = useLanguage();
  const ui = UI.home as Record<string, string>;
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  return (
    <>
      {/* ---------------- featured recipes (PHASE 1.3) ---------------- */}
      {featuredRecipes.length > 0 && (
        <section data-reveal aria-label={t(ui, "featured_title")} className="border-b-2 border-ink bg-surface">
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
            <SectionHeading kicker="// FEATURED.DB" title={t(ui, "featured_title")} />
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {featuredRecipes.map((recipe) => (
                <RecipeCard key={recipe.slug} recipe={recipe} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ---------------- recently added (PHASE 1.3) ---------------- */}
      {recentRecipes.length > 0 && (
        <section data-reveal aria-label={isFa ? "تازه اضافه‌شده‌ها" : "Recently Added"} className="border-b-2 border-ink bg-cream">
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
            <SectionHeading
              kicker="// RECENT.TAIL -6"
              title={isFa ? "تازه اضافه‌شده‌ها" : "Recently Added"}
            />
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
            <SectionHeading
              kicker="// EXPLORE.CAT"
              title={isFa ? "کاوش دسته‌ها" : "Explore Categories"}
            />
            <div className="space-y-10">
              {exploreVerticals.map(({ vertical, recipes }) => {
                const c = getVerticalColor(vertical.color);
                return (
                  <div key={vertical.id}>
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span
                          aria-hidden
                          {...c.data}
                          className={`inline-block h-4 w-4 border-2 border-ink ${c.bg}`}
                        />
                        <h3 className="font-display text-xl font-bold uppercase">
                          {isFa ? vertical.name_fa : vertical.name_en}
                        </h3>
                        <span className="hidden font-mono text-[10px] uppercase tracking-widest text-ink-soft sm:block">
                          {isFa ? vertical.tagline_fa : vertical.tagline_en}
                        </span>
                      </div>
                      <Link
                        href={`/recipes?vertical=${vertical.id}`}
                        className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-widest text-brand-deep"
                      >
                        {t(ui, "see_recipe")}
                        <Arrow className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                    </div>
                    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                      {recipes.map((recipe) => (
                        <RecipeCard key={recipe.slug} recipe={recipe} />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
