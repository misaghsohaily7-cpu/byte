import type { FavShelf } from "@/context/favorites-context";

export const GUEST_FAVORITES_STORAGE_KEY = "byte:favs:v2:guest";
export const LEGACY_FAVORITES_STORAGE_KEY = "byte:favs";
export const LEGACY_TYPED_FAVORITES_STORAGE_KEY = "byte:favs:v2";

/** Keep a signed-in person's local mirror separate from guest and other accounts. */
export function favoritesStorageKey(userId: string | null | undefined): string {
  return userId
    ? `byte:favs:v2:user:${encodeURIComponent(userId)}`
    : GUEST_FAVORITES_STORAGE_KEY;
}

export function mergeFavoriteShelves(...shelves: readonly FavShelf[]): FavShelf {
  return {
    recipes: [...new Set(shelves.flatMap((shelf) => shelf.recipes))],
    products: [...new Set(shelves.flatMap((shelf) => shelf.products))],
    articles: [...new Set(shelves.flatMap((shelf) => shelf.articles))],
  };
}
