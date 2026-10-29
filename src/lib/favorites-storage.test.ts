import { describe, expect, it } from "vitest";
import {
  favoritesStorageKey,
  GUEST_FAVORITES_STORAGE_KEY,
  mergeFavoriteShelves,
} from "./favorites-storage";

describe("favorites storage partitioning", () => {
  it("uses a guest shelf when there is no authenticated account", () => {
    expect(favoritesStorageKey(null)).toBe(GUEST_FAVORITES_STORAGE_KEY);
    expect(favoritesStorageKey(undefined)).toBe(GUEST_FAVORITES_STORAGE_KEY);
  });

  it("isolates signed-in shelves by account id", () => {
    expect(favoritesStorageKey("user-a")).not.toBe(favoritesStorageKey("user-b"));
    expect(favoritesStorageKey("user/a")).toContain("user%2Fa");
  });

  it("merges a guest shelf without duplicate ids and preserves type separation", () => {
    expect(
      mergeFavoriteShelves(
        { recipes: ["r1"], products: ["p1"], articles: [] },
        { recipes: ["r1", "r2"], products: [], articles: ["a1"] },
      ),
    ).toEqual({ recipes: ["r1", "r2"], products: ["p1"], articles: ["a1"] });
  });
});
