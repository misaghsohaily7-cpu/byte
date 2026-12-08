"use client";

import Link from "next/link";
import { Utensils } from "lucide-react";
import type { RecipeFamily } from "@/data/types";
import { buildFibonacciVariationLayout, resolveVariationImage } from "@/lib/variation-fibonacci";
import { toPersianDigits } from "@/lib/design/numbers";
import { ImageFrame } from "@/components/retro/image-frame";
import { cn } from "@/lib/utils";

/**
 * Displays a recipe's variation photos in a Fibonacci spiral mosaic ordered
 * from oldest (smallest tile) to newest (largest tile). Single-variation
 * recipes render a crisp full-bleed photo or vertical-tinted fallback.
 */
export function VariationFibonacciGallery({
  recipe,
  activeVariationSlug,
  isFa,
  priority = false,
}: {
  recipe: RecipeFamily;
  activeVariationSlug?: string;
  isFa: boolean;
  priority?: boolean;
}) {
  const tiles = buildFibonacciVariationLayout(recipe.variations, {
    fallbackImage: recipe.image,
    activeSlug: activeVariationSlug,
    maxTiles: 6,
  });

  if (tiles.length <= 1) {
    const single = tiles[0];
    const src = single ? single.image : resolveVariationImage({ steps: [] } as never, recipe.image);
    const label = single
      ? isFa
        ? `${recipe.title_fa} — ${single.variation.name_fa}`
        : `${recipe.title_en} — ${single.variation.name_en}`
      : isFa
        ? recipe.title_fa
        : recipe.title_en;

    if (!src) {
      return (
        <div className="flex aspect-[4/3] w-full items-center justify-center rounded-base border-2 border-border bg-[var(--vertical-muted)] shadow-hard-lg">
          <Utensils aria-hidden className="h-16 w-16 text-[var(--vertical-primary)]" />
        </div>
      );
    }

    return (
      <ImageFrame
        src={src}
        alt={label}
        aspect="aspect-[4/3]"
        sizes="(max-width: 768px) 100vw, 50vw"
        priority={priority}
        className="shadow-hard-lg"
      />
    );
  }

  return (
    <div
      dir="ltr"
      aria-label={isFa ? "گالری وریشن‌ها به ترتیب رشد" : "Variation photo gallery"}
      className="relative aspect-[4/3] w-full overflow-hidden rounded-base border-2 border-border bg-border shadow-hard-lg"
    >
      {tiles.map((tile) => {
        const name = isFa ? tile.variation.name_fa : tile.variation.name_en;
        const latestLabel = isFa ? "جدیدترین" : "Latest";
        const extraLabel = isFa
          ? `+${toPersianDigits(String(tile.overflowCount))}`
          : `+${tile.overflowCount}`;

        return (
          <Link
            key={tile.variation.id || tile.variation.slug}
            href={`/recipes/${recipe.slug}/${tile.variation.slug}`}
            aria-label={name}
            title={name}
            style={{
              left: `${tile.x}%`,
              top: `${tile.y}%`,
              width: `${tile.width}%`,
              height: `${tile.height}%`,
            }}
            className={cn(
              "group absolute block overflow-hidden border border-border/80 bg-cream focus-visible:z-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
              tile.isActive && "z-10 ring-2 ring-inset ring-mustard",
            )}
          >
            {tile.image ? (
              <img
                src={tile.image}
                alt={name}
                loading={tile.isNewest && priority ? "eager" : "lazy"}
                fetchPriority={tile.isNewest && priority ? "high" : undefined}
                decoding={tile.isNewest && priority ? "sync" : "async"}
                className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105 motion-reduce:transform-none"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-[var(--vertical-muted)]">
                <Utensils
                  aria-hidden
                  className={cn(
                    "text-[var(--vertical-primary)] transition-transform duration-200 group-hover:scale-110",
                    tile.isNewest ? "h-12 w-12" : "h-6 w-6",
                  )}
                />
              </div>
            )}

            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/20 to-transparent"
            />

            {tile.isNewest && (
              <span
                dir={isFa ? "rtl" : "ltr"}
                className="absolute start-2.5 top-2.5 rounded-base border border-border bg-mustard px-2 py-0.5 font-body text-[11px] font-bold text-ink-on-accent shadow-hard-xs"
              >
                {latestLabel}
              </span>
            )}

            {tile.overflowCount > 0 && (
              <span
                dir="ltr"
                className="absolute end-1.5 top-1.5 rounded-base border border-border bg-cream px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink"
              >
                {extraLabel}
              </span>
            )}

            <span
              dir={isFa ? "rtl" : "ltr"}
              className={cn(
                "absolute inset-x-0 bottom-0 truncate px-2 py-1.5 font-body font-bold text-cream",
                tile.isNewest ? "text-xs sm:text-sm" : "text-[10px] sm:text-xs",
              )}
            >
              {name}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
