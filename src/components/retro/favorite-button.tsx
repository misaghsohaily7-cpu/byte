"use client";

import { Heart } from "lucide-react";
import { useFavorites, type FavType } from "@/context/favorites-context";
import { useLanguage } from "@/context/language-context";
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
    <button
      type="button"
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
        "absolute end-3 top-3 z-20 inline-flex size-10 items-center justify-center border-2 border-ink shadow-hard-sm transition-all",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2",
        saved ? "bg-mustard text-ink" : "bg-cream text-ink hover:-translate-y-0.5 hover:bg-mustard",
        className,
      )}
    >
      <Heart className={cn("size-5", saved && "fill-current")} aria-hidden />
    </button>
  );
}
