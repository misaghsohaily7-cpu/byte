import { isPlaceholderImage } from "@/lib/placeholder-image";

/**
 * Curated local editorial food photographs used whenever a recipe, article,
 * playlist, or occasion card has an empty or placeholder image path.
 * Real database records remain untouched; missing-image detection in
 * `isPlaceholderImage()` keeps working for admin analytics and ranking.
 */
export const FALLBACK_FOOD_IMAGES = {
  cooking: "/img/fallbacks/cooking.jpg",
  bakery: "/img/fallbacks/bakery.jpg",
  pastry: "/img/fallbacks/pastry.jpg",
  coffee: "/img/fallbacks/coffee.jpg",
  drinks: "/img/fallbacks/drinks.jpg",
  health: "/img/fallbacks/health.jpg",
  article: "/img/fallbacks/article.jpg",
  breakfast: "/img/fallbacks/breakfast.jpg",
  banquet: "/img/fallbacks/banquet.jpg",
} as const;

export const OCCASION_FALLBACK_IMAGES = {
  breakfast: FALLBACK_FOOD_IMAGES.breakfast,
  weeknight: "/img/mexican-chicken-fajitas-spotlight.webp",
  banquet: FALLBACK_FOOD_IMAGES.banquet,
  picnic: FALLBACK_FOOD_IMAGES.bakery,
  snack: FALLBACK_FOOD_IMAGES.pastry,
  "post-workout": FALLBACK_FOOD_IMAGES.health,
} as const;

type FallbackVertical = "cooking" | "bakery" | "pastry" | "coffee" | "drinks" | "health";

const VERTICAL_SET = new Set<FallbackVertical>([
  "cooking",
  "bakery",
  "pastry",
  "coffee",
  "drinks",
  "health",
]);

export function resolveFoodImage(
  src: string | null | undefined,
  options?: {
    verticalId?: string | null;
    kind?: "recipe" | "article" | "variation" | "playlist" | "product" | "tool";
    slug?: string | null;
  },
): string {
  if (src && !isPlaceholderImage(src)) {
    return src;
  }

  if (options?.slug === "mexican-chicken-fajitas-mexican-chicken-fajitas") {
    return "/img/mexican-chicken-fajitas-spotlight.webp";
  }

  const v = options?.verticalId?.toLowerCase().trim() as FallbackVertical | undefined;
  if (v && VERTICAL_SET.has(v)) {
    return FALLBACK_FOOD_IMAGES[v];
  }

  if (options?.kind === "article") {
    return FALLBACK_FOOD_IMAGES.article;
  }

  return FALLBACK_FOOD_IMAGES.cooking;
}
