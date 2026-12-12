"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Clock3, Layers, Lock, Utensils } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/context/language-context";
import { UI, type RecipeCardSummary, type RecipeFamily, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { ImageFrame } from "@/components/retro/image-frame";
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
 * Shared recipe FAMILY card — clean elevated white food card with crisp
 * thumbnail overlay, scannable metadata, and vivid vertical accents.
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
      className="recipe-card group relative flex h-full min-w-0 flex-col overflow-hidden border-2 border-border border-s-4 border-s-[var(--vertical-primary)] bg-surface shadow-hard"
    >
      <Link href={`/recipes/${recipe.slug}`} aria-label={isFa ? recipe.title_fa : recipe.title_en} className="relative block w-full min-w-0 overflow-hidden">
        {isPlaceholderImage(recipe.image) ? (
          <div
            {...color.data}
            className="flex aspect-[16/10] w-full items-center justify-center border-b-2 border-border bg-[var(--vertical-muted)]"
          >
            <Utensils aria-hidden className="h-12 w-12 text-[var(--vertical-primary)] transition-transform duration-300 group-hover:scale-110" />
          </div>
        ) : (
          <ImageFrame
            src={recipe.image}
            alt={isFa ? recipe.title_fa : recipe.title_en}
            aspect="aspect-[16/10]"
            className="rounded-none border-0 border-b-2 border-border [&_img]:transition-transform [&_img]:duration-300 group-hover:[&_img]:scale-[1.04]"
          />
        )}
        <div className="pointer-events-none absolute top-2.5 start-2.5 z-10 flex flex-wrap items-center gap-1.5">
          <Badge
            variant="vertical"
            size="sm"
            dir={isFa ? "rtl" : "ltr"}
            {...color.data}
            className={cn("shadow-hard-xs font-bold", color.chip)}
          >
            {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : recipe.vertical}
          </Badge>
          {showMembershipBadge && (
            <Badge
              variant={accessTier === "pro" ? "solidBrand" : "mustard"}
              size="sm"
              dir={isFa ? "rtl" : "ltr"}
              className="gap-1 shadow-hard-xs font-bold"
            >
              <Lock className="h-3 w-3" aria-hidden />
              {t(ui, accessTier === "pro" ? "badge_pro" : "badge_club")}
            </Badge>
          )}
        </div>
        <span className="sr-only">{isFa ? recipe.title_fa : recipe.title_en}</span>
      </Link>
      <FavoriteButton slug={recipe.slug} type="recipe" />
      <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
        <Link
          href={`/recipes/${recipe.slug}`}
          className="flex min-w-0 flex-1 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
        >
          {recipe.category && (
            <span
              className={cn(
                "text-brand-deep",
                isFa ? "font-body text-[11px] font-bold" : "font-mono text-[10px] font-bold uppercase tracking-widest",
              )}
            >
              {recipe.category}
            </span>
          )}

          <h3 className="mt-1.5 line-clamp-2 min-h-[3rem] font-display text-base font-bold leading-snug text-ink transition-colors group-hover:text-brand-deep sm:text-lg">
            {isFa ? recipe.title_fa : recipe.title_en}
          </h3>
          <p className="body-fa mt-1.5 hidden flex-1 text-sm leading-6 text-ink-soft sm:line-clamp-2">
            {isFa ? recipe.description_fa : recipe.description_en}
          </p>

          <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-medium text-ink-soft">
            <span className="inline-flex items-center gap-1">
              <Clock3 className="size-3.5 text-brand-deep" aria-hidden />
              <span>{formatRecipeDuration(recipe.prep_min + recipe.cook_min, isFa)}</span>
            </span>
            <span aria-hidden className="text-line">·</span>
            <span>{t(difficulty, recipe.difficulty)}</span>
            <span aria-hidden className="text-line">·</span>
            <span className="inline-flex items-center gap-1">
              <Layers className="size-3.5 text-ink-soft" aria-hidden />
              <span>
                {isFa ? toPersianDigits(String(variationCount)) : String(variationCount).padStart(2, "0")} {t(ui, "variations_label")}
              </span>
            </span>
            {nutrition && nutrition.coverage.covered > 0 && (
              <KcalBadge summary={nutrition} lang={isFa ? "fa" : "en"} verticalColor={vertical?.color ?? "mustard"} />
            )}
          </div>

          {recipe.partner && (
            <Badge variant="mustard" size="sm" dir={isFa ? "rtl" : "ltr"} className="mt-3 w-fit font-bold">
              {isFa ? `اثر ${recipe.partner.name}` : `By ${recipe.partner.name}`}
            </Badge>
          )}

          <span
            className={cn(
              "mt-4 inline-flex items-center gap-1.5 border-t-2 border-line pt-3 text-brand-deep",
              isFa ? "font-body text-xs font-bold" : "font-mono text-xs font-bold uppercase tracking-widest",
            )}
          >
            {t(ui, "see_recipe")}
            <Arrow
              className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1 motion-reduce:transform-none"
              aria-hidden
            />
          </span>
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
