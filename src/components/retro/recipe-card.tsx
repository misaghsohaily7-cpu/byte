"use client";

import { Clock3, Layers, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/context/language-context";
import { UI, type RecipeCardSummary, type RecipeFamily, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { TagChip } from "@/components/retro/tag-chip";
import { KcalBadge } from "@/components/recipe/recipe-nutrition";
import type { RecipeFamilyCalorieSummary } from "@/lib/recipe-nutrition";
import { formatRecipeDuration } from "@/lib/recipe-family-summary";
import { toPersianDigits } from "@/lib/design/numbers";
import { resolveFoodImage } from "@/lib/fallback-food-image";
import { Badge } from "@/components/ui/badge";
import { FavoriteButton } from "@/components/retro/favorite-button";
import { ByteCard, ByteCardPhotoPill } from "@/components/retro/byte-card";

/**
 * Shared recipe FAMILY card built on the universal ByteCard shell.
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
  const variationCount = "variationCount" in recipe ? recipe.variationCount : recipe.variations.length;
  const accessTier = "access_level" in recipe ? recipe.access_level : undefined;
  const isLocked = "content_locked" in recipe && Boolean(recipe.content_locked);
  const showMembershipBadge = accessTier === "pro" || accessTier === "club" || isLocked;
  const title = isFa ? recipe.title_fa : recipe.title_en;
  const descriptionText = isFa ? recipe.description_fa : recipe.description_en;
  const coverImage = resolveFoodImage(recipe.image, {
    verticalId: recipe.vertical,
    kind: "recipe",
    slug: recipe.slug,
  });

  return (
    <ByteCard
      className="recipe-card"
      href={`/recipes/${recipe.slug}`}
      ariaLabel={title}
      verticalColor={vertical?.color ?? "mustard"}
      isFa={isFa}
      photoSrc={coverImage}
      photoAlt={title}
      topStartBadges={
        <>
          <Badge
            variant="vertical"
            size="sm"
            dir={isFa ? "rtl" : "ltr"}
            {...color.data}
            className={cn("font-bold shadow-hard-xs", color.chip)}
          >
            {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : recipe.vertical}
          </Badge>
          {showMembershipBadge && (
            <Badge
              variant={accessTier === "pro" ? "solidBrand" : "mustard"}
              size="sm"
              dir={isFa ? "rtl" : "ltr"}
              className="gap-1 font-bold shadow-hard-xs"
            >
              <Lock className="h-3 w-3" aria-hidden />
              {t(ui, accessTier === "pro" ? "badge_pro" : "badge_club")}
            </Badge>
          )}
        </>
      }
      bottomStartPill={
        <ByteCardPhotoPill>
          <Clock3 className="size-3 text-mustard" aria-hidden />
          <span>{formatRecipeDuration(recipe.prep_min + recipe.cook_min, isFa)}</span>
        </ByteCardPhotoPill>
      }
      topEndAction={<FavoriteButton slug={recipe.slug} type="recipe" />}
      eyebrow={
        recipe.category ? (
          <span
            className={cn(
              "text-brand-deep",
              isFa ? "font-body text-[11px] font-bold" : "font-mono text-[10px] font-bold uppercase tracking-widest",
            )}
          >
            {recipe.category}
          </span>
        ) : undefined
      }
      title={title}
      description={descriptionText ? <span className="body-fa">{descriptionText}</span> : undefined}
      meta={
        <>
          <span>{t(difficulty, recipe.difficulty)}</span>
          <span aria-hidden className="text-line">·</span>
          <span className="inline-flex items-center gap-1">
            <Layers className="size-3.5 text-ink-soft" aria-hidden />
            <span>
              {isFa ? toPersianDigits(String(variationCount)) : String(variationCount).padStart(2, "0")}
            </span>{" "}
            <span>{t(ui, "variations_label")}</span>
          </span>
          {nutrition && nutrition.coverage.covered > 0 && (
            <KcalBadge summary={nutrition} lang={isFa ? "fa" : "en"} verticalColor={vertical?.color ?? "mustard"} />
          )}
        </>
      }
      bodyExtra={
        recipe.partner ? (
          <Badge variant="mustard" size="sm" dir={isFa ? "rtl" : "ltr"} className="mt-2.5 w-fit font-bold">
            {isFa ? `اثر ${recipe.partner.name}` : `By ${recipe.partner.name}`}
          </Badge>
        ) : undefined
      }
      footerCta={t(ui, "see_recipe")}
      afterBody={
        recipe.tags.length > 0 ? (
          <div dir={isFa ? "rtl" : "ltr"} className="mt-3 flex flex-wrap justify-start gap-1.5">
            {recipe.tags.slice(0, 3).map((tag) => (
              <TagChip key={tag} slug={tag} className="recipe-card-tag" />
            ))}
          </div>
        ) : undefined
      }
    />
  );
}
