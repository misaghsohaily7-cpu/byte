"use client";

/**
 * BYTE image treatment: 2px ink border + small monospace label sticker.
 * Used for recipe heroes, article covers and gallery placeholders.
 */

interface ImageFrameProps {
  src: string;
  alt: string;
  label: string;
  className?: string;
  aspect?: string; // tailwind aspect class, default 4/3
}

export function ImageFrame({
  src,
  alt,
  label,
  className,
  aspect = "aspect-[4/3]",
}: ImageFrameProps) {
  return (
    <div className={`relative border-2 border-ink bg-surface-dim ${className ?? ""}`}>
      <div className={`${aspect} w-full overflow-hidden`}>
        <img
          src={src}
          alt={alt}
          loading="lazy"
          className="h-full w-full object-cover"
        />
      </div>
      <span className="sticker absolute top-2 start-2 max-w-[80%] truncate">{label}</span>
    </div>
  );
}
