"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Lock, Utensils } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/context/language-context";
import { UI, type RecipeCardSummary, type RecipeFamily, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { ImageFrame } from "@/components/retro/image-frame";
import { SpecBadge } from "@/components/retro/spec-badge";
import { TagChip } from "@/components/retro/tag-chip";
import { KcalBadge } from "@/components/recipe/recipe-nutrition";
import type { RecipeFamilyCalorieSummary } from "@/lib/recipe-nutrition";
import { formatRecipeDuration } from "@/lib/recipe-family-summary";
import { toPersianDigits } from "@/lib/design/numbers";
import { isPlaceholderImage } from "@/lib/placeholder-image";
import { Badge } from "@/components/ui/badge";
import { Surface } from "@/components/ui/surface";
import { FavoriteButton } from "@/components/retro/favorite-button";

/**
 * Shared recipe FAMILY card — used on the /recipes listing grid,
 * and later on search results + favorites. Links to the family page.
 *
 * The optional nutrition badge compares calories per serving across the
 * family's variations. Partial variation coverage is disclosed in its title.
 */
export function RecipeCard({
  recipe,
  nutrition,
}: {
  recipe: RecipeFamily | RecipeCardSummary;
  /** UI5 — absent on surfaces that don't provide the SSR index (e.g. home) */
  nutrition?: RecipeFamilyCalorieSummary;
}) {
  const { getVertical } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.home as Record<string, string>;
  const difficulty = UI.difficulty as Record<string, string>;
  const vertical = getVertical(recipe.vertical);
  const color = getVerticalColor(vertical?.color ?? "mustard");
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const variationCount = "variationCount" in recipe ? recipe.variationCount : recipe.variations.length;
  const accessTier = "access_level" in recipe ? recipe.access_level : undefined;
  const isLocked = "content_locked" in recipe && Boolean(recipe.content_locked);
  const showMembershipBadge = accessTier === "pro" || accessTier === "club" || isLocked;

  return (
    <Surface
      {...color.data}
      variant="raised"
      interactive
      className="recipe-card group relative flex h-full min-w-0 flex-col overflow-hidden border-s-4 border-s-[var(--vertical-primary)] transition-colors"
    >
      {/* D1 — never a placeholder/"Z" logo on public: a vertical-tinted panel */}
      <Link href={`/recipes/${recipe.slug}`} aria-label={isFa ? recipe.title_fa : recipe.title_en} className="block w-full min-w-0">
        {isPlaceholderImage(recipe.image) ? (
          <div
            {...color.data}
            className="flex aspect-[16/10] w-full items-center justify-center border-b-2 border-border bg-[var(--vertical-muted)]"
          >
            <Utensils aria-hidden className="h-12 w-12 text-[var(--vertical-primary)] transition-transform group-hover:scale-110" />
          </div>
        ) : (
          <ImageFrame
            src={recipe.image}
            alt={isFa ? recipe.title_fa : recipe.title_en}
            aspect="aspect-[16/10]"
            className="rounded-none border-0 border-b-2 border-border"
          />
        )}
        <span className="sr-only">{isFa ? recipe.title_fa : recipe.title_en}</span>
      </Link>
      <FavoriteButton slug={recipe.slug} type="recipe" />
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <Link
          href={`/recipes/${recipe.slug}`}
          className="flex min-w-0 flex-1 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
        >
        {/* world + category rail */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              variant="vertical"
              size="sm"
              dir={isFa ? "rtl" : "ltr"}
              {...color.data}
              className={cn("gap-1.5 font-bold", color.chip)}
            >
              <span aria-hidden className="inline-block h-2 w-2 rounded-base border border-border bg-current opacity-40" />
              {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : recipe.vertical}
            </Badge>
            {showMembershipBadge && (
              <Badge
                variant={accessTier === "pro" ? "solidBrand" : "mustard"}
                size="sm"
                dir={isFa ? "rtl" : "ltr"}
                className="gap-1 font-bold"
              >
                <Lock className="h-3 w-3" aria-hidden />
                {t(ui, accessTier === "pro" ? "badge_pro" : "badge_club")}
              </Badge>
            )}
          </div>
          <span
            className={cn(
              "text-ink-soft",
              isFa ? "font-body text-xs font-medium" : "font-mono text-[10px] uppercase tracking-widest",
            )}
          >
            {recipe.category}
          </span>
        </div>

        <h3 className="mt-3 line-clamp-2 min-h-12 font-display text-lg font-bold leading-snug sm:text-xl">
          {isFa ? recipe.title_fa : recipe.title_en}
        </h3>
        <p className="body-fa mt-2 hidden flex-1 text-ink-soft sm:line-clamp-2">
          {isFa ? recipe.description_fa : recipe.description_en}
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {/* D1 — hide the kcal chip entirely when NOTHING has nutrition data */}
          {nutrition && nutrition.coverage.covered > 0 && <KcalBadge summary={nutrition} lang={isFa ? "fa" : "en"} verticalColor={vertical?.color ?? "mustard"} />}
          <SpecBadge
            label={t(ui, "time_label")}
            value={formatRecipeDuration(recipe.prep_min + recipe.cook_min, isFa)}
          />
          <SpecBadge label={t(ui, "difficulty_label")} value={t(difficulty, recipe.difficulty)} />
          {variationCount > 1 && <SpecBadge
            label={t(ui, "variations_label")}
            value={isFa ? toPersianDigits(String(variationCount)) : String(variationCount).padStart(2, "0")}
          />}
        </div>

        {recipe.partner && (
          <Badge variant="mustard" size="sm" dir={isFa ? "rtl" : "ltr"} className="mt-3 w-fit font-bold">
            {isFa ? `اثر ${recipe.partner.name}` : `By ${recipe.partner.name}`}
          </Badge>
        )}

        <span
          className={cn(
            "mt-4 inline-flex items-center gap-1.5 text-brand-deep",
            isFa ? "font-body text-xs font-bold" : "font-mono text-xs font-bold uppercase tracking-widest",
          )}
        >
          {t(ui, "see_recipe")}
          <Arrow
            className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1 motion-reduce:transform-none"
            aria-hidden
          />
        </span>

        {/* Keep tags outside the recipe link so each can open its own registry page. */}
        </Link>
        {recipe.tags.length > 0 && (
          <div dir={isFa ? "rtl" : "ltr"} className="mt-3 flex flex-wrap justify-start gap-1.5">
            {recipe.tags.slice(0, 3).map((tag) => (
              <TagChip key={tag} slug={tag} className="recipe-card-tag" />
            ))}
          </div>
        )}
      </div>
    </Surface>
  );
}
