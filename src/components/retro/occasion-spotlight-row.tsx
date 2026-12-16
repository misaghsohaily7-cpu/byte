"use client";

import { Sparkles } from "lucide-react";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { SectionActionLink } from "@/components/retro/action-link";
import { RecipeCard } from "@/components/retro/recipe-card";
import type { RecipeCardSummary, RecipeFamily } from "@/data/types";
import type { ResolvedOccasionSpotlight } from "@/lib/curated-discovery";
import type { RecipeFamilyCalorieSummary } from "@/lib/recipe-nutrition";
import type { AnnouncementTone } from "@/lib/site-config";
import { toPersianDigits } from "@/lib/design/numbers";
import { cn } from "@/lib/utils";

const ACCENT_BORDER_BY_TONE: Record<AnnouncementTone, string> = {
  brand: "border-s-4 border-s-brand-deep",
  mustard: "border-s-4 border-s-mustard",
  leaf: "border-s-4 border-s-leaf-deep",
  ink: "border-s-4 border-s-ink",
};

const BADGE_VARIANT_BY_TONE: Record<AnnouncementTone, BadgeProps["variant"]> = {
  brand: "solidBrand",
  mustard: "mustard",
  leaf: "solidLeaf",
  ink: "default",
};

function formatCount(value: number, isFa: boolean): string {
  return isFa ? toPersianDigits(value.toLocaleString("en-US")) : value.toLocaleString("en-US");
}

export function OccasionSpotlightRow({
  spotlight,
  isFa,
  nutritionIndex,
  className,
}: {
  spotlight: ResolvedOccasionSpotlight<RecipeFamily | RecipeCardSummary>;
  isFa: boolean;
  nutritionIndex?: Record<string, RecipeFamilyCalorieSummary>;
  className?: string;
}) {
  const title = isFa ? spotlight.titleFa : spotlight.titleEn;
  const subtitle = isFa ? spotlight.subtitleFa : spotlight.subtitleEn;
  const badgeText = isFa ? spotlight.badgeFa : spotlight.badgeEn;
  const allLabel = isFa
    ? `همهٔ دستورهای ${spotlight.tagNameFa}`
    : `All ${spotlight.tagNameEn} recipes`;

  return (
    <div
      aria-label={title}
      className={cn(
        "mb-6 rounded-base border-2 border-border bg-surface p-4 shadow-hard-sm sm:mb-8 sm:p-5",
        ACCENT_BORDER_BY_TONE[spotlight.tone],
        className,
      )}
    >
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={BADGE_VARIANT_BY_TONE[spotlight.tone]}
              size="xs"
              className="gap-1 font-body font-bold normal-case tracking-normal"
            >
              <Sparkles className="size-3" aria-hidden />
              <span>{badgeText}</span>
            </Badge>
            {spotlight.totalMatched > 0 && (
              <Badge
                variant="outline"
                size="xs"
                className="font-body font-bold normal-case tracking-normal text-ink-soft"
              >
                {formatCount(spotlight.totalMatched, isFa)}{" "}
                {isFa ? "دستور" : spotlight.totalMatched === 1 ? "recipe" : "recipes"}
              </Badge>
            )}
          </div>
          <h3 className="mt-2 font-display text-xl font-bold leading-snug text-ink sm:text-2xl">
            {title}
          </h3>
          {subtitle && (
            <p className="mt-1 max-w-[65ch] font-body text-xs leading-6 text-ink-soft sm:text-sm">
              {subtitle}
            </p>
          )}
        </div>

        <SectionActionLink
          href={spotlight.href}
          label={allLabel}
          isFa={isFa}
          size="sm"
        />
      </div>

      {spotlight.recipes.length > 0 ? (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {spotlight.recipes.map((recipe) => (
            <RecipeCard
              key={recipe.slug}
              recipe={recipe}
              nutrition={nutritionIndex?.[recipe.slug]}
            />
          ))}
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-base border border-dashed border-border bg-surface-dim px-4 py-3.5 text-xs text-ink-soft">
          <span>
            {isFa
              ? `هنوز دستوری با برچسب «${spotlight.tagNameFa}» ثبت نشده است.`
              : `No recipes tagged with “${spotlight.tagNameEn}” yet.`}
          </span>
          <SectionActionLink
            href="/recipes?tagGroup=occasion"
            label={isFa ? "مرور همهٔ مناسبت‌ها" : "Browse all occasions"}
            isFa={isFa}
            size="xs"
          />
        </div>
      )}
    </div>
  );
}
