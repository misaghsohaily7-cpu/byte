import type { Variation } from "@/data/types";
import { isPlaceholderImage } from "@/lib/placeholder-image";

export interface FibonacciTile {
  variation: Variation;
  image: string | null;
  /** Fibonacci weight from oldest (smallest) to newest (largest) */
  weight: number;
  /** 0-based order from oldest (0) to newest (count - 1) */
  order: number;
  isNewest: boolean;
  isActive: boolean;
  /** Percentage geometry inside a 100x100 golden-spiral container */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Number of older variations folded into the smallest tile when total > maxTiles */
  overflowCount: number;
}

/**
 * Pick the most representative image for a single variation:
 * prefers the finished / latest non-placeholder step image, falling back to
 * the parent recipe image when provided.
 */
export function resolveVariationImage(variation: Variation, fallbackImage?: string): string | null {
  for (let i = variation.steps.length - 1; i >= 0; i -= 1) {
    const src = variation.steps[i]?.image?.trim();
    if (src && !isPlaceholderImage(src)) return src;
  }
  const fallback = fallbackImage?.trim();
  if (fallback && !isPlaceholderImage(fallback)) return fallback;
  return null;
}

/**
 * Generate strictly increasing Fibonacci weights `[1, 2, 3, 5, 8, 13, ...]`
 * from oldest variation (smallest tile) to newest variation (largest tile).
 */
export function fibonacciSequence(count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [1];
  const weights = [1, 2];
  while (weights.length < count) {
    const len = weights.length;
    weights.push(weights[len - 1] + weights[len - 2]);
  }
  return weights;
}

/**
 * Recursively partitions a 100x100 canvas along a golden-ratio spiral so each
 * newer variation receives strictly larger area matching the Fibonacci series.
 * Index 0 of `variations` is treated as oldest, and the last element as newest.
 */
export function buildFibonacciVariationLayout(
  variations: Variation[],
  options?: {
    fallbackImage?: string;
    activeSlug?: string;
    maxTiles?: number;
  },
): FibonacciTile[] {
  const maxTiles = Math.max(1, options?.maxTiles ?? 6);
  if (variations.length === 0) return [];

  const overflowCount = Math.max(0, variations.length - maxTiles);
  const visible = overflowCount > 0 ? variations.slice(-maxTiles) : variations;
  const weights = fibonacciSequence(visible.length);

  const tiles: FibonacciTile[] = new Array(visible.length);
  let box = { x: 0, y: 0, width: 100, height: 100 };
  let remainingSum = weights.reduce((acc, w) => acc + w, 0);

  for (let i = visible.length - 1, depth = 0; i >= 0; i -= 1, depth += 1) {
    const variation = visible[i];
    const weight = weights[i];
    let tileBox: { x: number; y: number; width: number; height: number };

    if (i === 0) {
      tileBox = { ...box };
    } else {
      const ratio = weight / remainingSum;
      if (depth % 2 === 0) {
        const tileW = box.width * ratio;
        tileBox = { x: box.x, y: box.y, width: tileW, height: box.height };
        box = { x: box.x + tileW, y: box.y, width: box.width - tileW, height: box.height };
      } else {
        const tileH = box.height * ratio;
        tileBox = { x: box.x, y: box.y, width: box.width, height: tileH };
        box = { x: box.x, y: box.y + tileH, width: box.width, height: box.height - tileH };
      }
      remainingSum -= weight;
    }

    tiles[i] = {
      variation,
      image: resolveVariationImage(variation, options?.fallbackImage),
      weight,
      order: i,
      isNewest: i === visible.length - 1,
      isActive: Boolean(options?.activeSlug && variation.slug === options.activeSlug),
      x: tileBox.x,
      y: tileBox.y,
      width: tileBox.width,
      height: tileBox.height,
      overflowCount: i === 0 ? overflowCount : 0,
    };
  }

  return tiles;
}
