"use client";

import { Heart } from "lucide-react";
import { useFavorites, type FavType } from "@/context/favorites-context";
import { useLanguage } from "@/context/language-context";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pixelBurst } from "@/lib/motion";

/** Floating save control shared by public recipe, article, and product cards. */
export function FavoriteButton({
  slug,
  type,
  className,
}: {
  slug: string;
  type: FavType;
  className?: string;
}) {
  const { isFa } = useLanguage();
  const { isFavorite, toggleFavorite } = useFavorites();
  const saved = isFavorite(slug, type);
  const label = saved
    ? (isFa ? "حذف از علاقه‌مندی‌ها" : "Remove from favorites")
    : (isFa ? "افزودن به علاقه‌مندی‌ها" : "Add to favorites");

  return (
    <Button
      type="button"
      size="icon"
      variant={saved ? "mustard" : "outline"}
      aria-label={label}
      aria-pressed={saved}
      title={label}
      data-favorite-active={saved ? "true" : "false"}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!saved) void pixelBurst(event.currentTarget);
        toggleFavorite(slug, type);
      }}
      className={cn(
        "absolute end-3 top-3 z-20 size-11 min-h-11 sm:size-10 sm:min-h-10",
        saved ? "bg-mustard text-ink-on-accent" : "bg-cream text-ink hover:bg-mustard hover:text-ink-on-accent",
        className,
      )}
    >
      <Heart className={cn("size-5", saved && "fill-current")} aria-hidden />
    </Button>
  );
}
