import { describe, expect, it } from "vitest";
import type { Variation } from "@/data/types";
import {
  buildFibonacciVariationLayout,
  fibonacciSequence,
  resolveVariationImage,
} from "./variation-fibonacci";

function makeVariation(index: number, stepImage?: string): Variation {
  return {
    id: `var-${index}`,
    slug: `v-${index}`,
    name_fa: `نسخه ${index}`,
    name_en: `Version ${index}`,
    source: "BYTE",
    fermentation: { type: "none", time_h: 0, temp_c: 0 },
    formula: { target: { pieces: 1, weight_per_piece_g: 500 }, items: [] },
    steps: stepImage ? [{ text_fa: "مرحله", text_en: "Step", image: stepImage }] : [],
  };
}

describe("variation-fibonacci layout engine", () => {
  it("generates strictly growing Fibonacci weights starting at 1, 2, 3, 5, 8", () => {
    expect(fibonacciSequence(0)).toEqual([]);
    expect(fibonacciSequence(1)).toEqual([1]);
    expect(fibonacciSequence(2)).toEqual([1, 2]);
    expect(fibonacciSequence(5)).toEqual([1, 2, 3, 5, 8]);
    expect(fibonacciSequence(6)).toEqual([1, 2, 3, 5, 8, 13]);
  });

  it("covers exactly 100% of the 100x100 canvas and strictly grows tile area from oldest to newest", () => {
    for (let count = 1; count <= 6; count += 1) {
      const variations = Array.from({ length: count }, (_, i) => makeVariation(i + 1));
      const tiles = buildFibonacciVariationLayout(variations, { fallbackImage: "/img/hero.webp" });
      expect(tiles).toHaveLength(count);

      const totalArea = tiles.reduce((sum, tile) => sum + tile.width * tile.height, 0);
      expect(totalArea).toBeCloseTo(10000, 6);

      for (let i = 1; i < tiles.length; i += 1) {
        const prevArea = tiles[i - 1].width * tiles[i - 1].height;
        const currArea = tiles[i].width * tiles[i].height;
        expect(currArea).toBeGreaterThan(prevArea);
      }

      expect(tiles[0].order).toBe(0);
      expect(tiles[tiles.length - 1].isNewest).toBe(true);
    }
  });

  it("caps visible mosaic tiles and annotates overflow on the oldest visible tile", () => {
    const variations = Array.from({ length: 8 }, (_, i) => makeVariation(i + 1));
    const tiles = buildFibonacciVariationLayout(variations, { maxTiles: 6, activeSlug: "v-7" });

    expect(tiles).toHaveLength(6);
    expect(tiles[0].variation.slug).toBe("v-3");
    expect(tiles[0].overflowCount).toBe(2);
    expect(tiles[4].isActive).toBe(true);
    expect(tiles[5].variation.slug).toBe("v-8");
    expect(tiles[5].isNewest).toBe(true);
  });

  it("prefers the latest non-placeholder step image over fallback recipe image", () => {
    const withStepPhoto = {
      ...makeVariation(1),
      steps: [
        { text_fa: "۱", text_en: "1", image: "/img/step1.webp" },
        { text_fa: "۲", text_en: "2", image: "/img/final.webp" },
      ],
    };
    expect(resolveVariationImage(withStepPhoto, "/img/family.webp")).toBe("/img/final.webp");
    expect(resolveVariationImage(makeVariation(2, "/logo.svg"), "/img/family.webp")).toBe("/img/family.webp");
    expect(resolveVariationImage(makeVariation(3), "/logo.svg")).toBeNull();
  });
});
