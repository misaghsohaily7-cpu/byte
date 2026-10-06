"use client";

import { Package } from "lucide-react";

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
}: ImageFrameProps) {
  return (
    <div className={`relative border-2 border-ink bg-surface-dim ${className ?? ""}`}>
      <div className={`${aspect} w-full overflow-hidden`}>
        {isPlaceholderImage(src) ? (
          <div className="flex h-full w-full items-center justify-center bg-surface-dim">
            <Package aria-hidden className="h-10 w-10 text-ink-soft/40" />
          </div>
        ) : (
          <img src={src} alt={alt} loading="lazy" className="h-full w-full object-cover" />
        )}
      </div>
      {showLabel && label && <span className="sticker absolute top-2 start-2 max-w-[80%] truncate">{label}</span>}
    </div>
  );
}
