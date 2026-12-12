/**
 * placeholder-image.ts (D1) — PURE detection of non-photo image sources.
 * The seed/legacy rows use the square BYTE "Z" logo (or an empty string)
 * where a real photo is missing; public surfaces must never render those as
 * a giant placeholder. Real illustrations live under /img/*.svg and are NOT
 * treated as placeholders.
 */

const PLACEHOLDER_SRCS = new Set(["/logo.svg", "/logo.png", "/placeholder.svg", "/placeholder.png"]);

export function isPlaceholderImage(src: string | null | undefined): boolean {
  if (!src) return true;
  const s = src.trim();
  if (!s) return true;
  if (PLACEHOLDER_SRCS.has(s)) return true;
  return /placeholder/i.test(s);
}

/** True for local raster photos under `/` that Next `<Image>` can optimize. */
export function isLocalRaster(src: string): boolean {
  return src.startsWith("/") && !src.startsWith("//") && /\.(?:avif|jpe?g|png|webp)(?:[?#]|$)/i.test(src);
}
