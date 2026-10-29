"use client";

import { Package } from "lucide-react";
import Image from "next/image";

import { isPlaceholderImage } from "@/lib/placeholder-image";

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
}

const DEFAULT_IMAGE_SIZES = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw";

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
}: ImageFrameProps) {
  return (
    <div className={`relative border-2 border-ink bg-surface-dim ${className ?? ""}`}>
      <div className={`${aspect} relative w-full overflow-hidden`}>
        {isPlaceholderImage(src) ? (
          <div className="flex h-full w-full items-center justify-center bg-surface-dim">
            <Package aria-hidden className="h-10 w-10 text-ink-soft/40" />
          </div>
        ) : isOptimizableLocalRaster(src) ? (
          <Image src={src} alt={alt} fill sizes={sizes} loading="lazy" className="object-cover" />
        ) : (
          <img src={src} alt={alt} loading="lazy" decoding="async" className="h-full w-full object-cover" />
        )}
      </div>
      {showLabel && label && <span className="sticker absolute top-2 start-2 max-w-[80%] truncate">{label}</span>}
    </div>
  );
}
