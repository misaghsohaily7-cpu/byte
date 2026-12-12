"use client";

import { Package } from "lucide-react";
import Image from "next/image";

import { isPlaceholderImage } from "@/lib/placeholder-image";
import { cn } from "@/lib/utils";

interface ImageFrameProps {
  src: string;
  alt: string;
  /** optional mono filename sticker — HIDDEN by default (admin/dev opt-in) */
  label?: string;
  /**
   * D1: the filename sticker is a DEV artifact. Public surfaces leave this
   * false (the default); admin surfaces that find it useful opt in.
   */
  showLabel?: boolean;
  className?: string;
  aspect?: string; // tailwind aspect class, default 4/3
  sizes?: string;
  /** Mark LCP hero images eager with high fetchPriority (avoids deprecated Next priority prop). */
  priority?: boolean;
}

const DEFAULT_IMAGE_SIZES = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw";
const ASPECT_DIMENSIONS: Record<string, { width: number; height: number }> = {
  "aspect-[16/10]": { width: 800, height: 500 },
  "aspect-[4/3]": { width: 800, height: 600 },
  "aspect-[6/5]": { width: 720, height: 600 },
  "aspect-[16/9]": { width: 1280, height: 720 },
  "aspect-video": { width: 1280, height: 720 },
  "aspect-square": { width: 800, height: 800 },
};

function resolveAspectDimensions(aspect: string): { width: number; height: number } {
  for (const [token, dims] of Object.entries(ASPECT_DIMENSIONS)) {
    if (aspect.includes(token)) return dims;
  }
  return { width: 800, height: 600 };
}

function isOptimizableLocalRaster(src: string): boolean {
  if (!src.startsWith("/") || src.startsWith("//")) return false;
  return /\.(?:avif|jpe?g|png|webp)(?:[?#]|$)/i.test(src);
}

/**
 * BYTE image treatment: 2px ink border + optional monospace label sticker.
 * Used for recipe heroes, article covers and gallery placeholders.
 */
export function ImageFrame({
  src,
  alt,
  label,
  showLabel = false,
  className,
  aspect = "aspect-[4/3]",
  sizes = DEFAULT_IMAGE_SIZES,
  priority = false,
}: ImageFrameProps) {
  const { width, height } = resolveAspectDimensions(aspect);
  return (
    <div className={cn("relative overflow-hidden rounded-base border-2 border-border bg-surface-dim", className)}>
      <div className={cn("relative w-full overflow-hidden", aspect)}>
        {isPlaceholderImage(src) ? (
          <div className="flex h-full w-full items-center justify-center bg-surface-dim">
            <Package aria-hidden className="h-10 w-10 text-ink-soft/40" />
          </div>
        ) : isOptimizableLocalRaster(src) ? (
          <Image
            src={src}
            alt={alt}
            width={width}
            height={height}
            sizes={sizes}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : undefined}
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            src={src}
            alt={alt}
            width={width}
            height={height}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : undefined}
            decoding={priority ? "sync" : "async"}
            className="h-full w-full object-cover"
          />
        )}
      </div>
      {showLabel && label && <span className="sticker absolute top-2 start-2 max-w-[80%] truncate">{label}</span>}
    </div>
  );
}
