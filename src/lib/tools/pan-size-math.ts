/**
 * Approximate batter scaling by pan base area. This is intentionally limited
 * to same-shape pans and assumes equal depth; it does not estimate bake time.
 */

export type PanShape = "round" | "square" | "rectangular";

export interface PanSize {
  key: string;
  widthCm: number;
  lengthCm?: number;
}

export interface PanDimensions {
  shape: PanShape;
  widthCm: number;
  lengthCm?: number;
}

export const PAN_SIZES: Record<PanShape, PanSize[]> = {
  round: [
    { key: "15", widthCm: 15 },
    { key: "18", widthCm: 18 },
    { key: "20", widthCm: 20 },
    { key: "23", widthCm: 23 },
    { key: "25", widthCm: 25 },
    { key: "28", widthCm: 28 },
  ],
  square: [
    { key: "15", widthCm: 15 },
    { key: "18", widthCm: 18 },
    { key: "20", widthCm: 20 },
    { key: "23", widthCm: 23 },
    { key: "25", widthCm: 25 },
  ],
  rectangular: [
    { key: "20x30", widthCm: 20, lengthCm: 30 },
    { key: "23x33", widthCm: 23, lengthCm: 33 },
    { key: "25x38", widthCm: 25, lengthCm: 38 },
  ],
};

export function panBaseArea(shape: PanShape, pan: Pick<PanSize, "widthCm" | "lengthCm">): number {
  if (!Number.isFinite(pan.widthCm) || pan.widthCm <= 0) return Number.NaN;
  if (shape === "round") return Math.PI * (pan.widthCm / 2) ** 2;
  if (shape === "square") return pan.widthCm ** 2;
  if (shape === "rectangular") {
    if (typeof pan.lengthCm !== "number" || !Number.isFinite(pan.lengthCm) || pan.lengthCm <= 0) return Number.NaN;
    return pan.widthCm * pan.lengthCm;
  }
  return Number.NaN;
}

export function calculatePanSizeFactor(shape: PanShape, from: PanSize, to: PanSize): number | null {
  const fromArea = panBaseArea(shape, from);
  const toArea = panBaseArea(shape, to);
  if (![fromArea, toArea].every((area) => Number.isFinite(area) && area > 0)) return null;
  return toArea / fromArea;
}

export function calculatePanComparison(from: PanDimensions, to: PanDimensions): {
  fromArea: number;
  toArea: number;
  factor: number;
} | null {
  const fromArea = panBaseArea(from.shape, from);
  const toArea = panBaseArea(to.shape, to);
  if (![fromArea, toArea].every((area) => Number.isFinite(area) && area > 0)) return null;
  if (from.widthCm > 200 || to.widthCm > 200 || (from.lengthCm ?? 0) > 300 || (to.lengthCm ?? 0) > 300) return null;
  return { fromArea, toArea, factor: toArea / fromArea };
}
