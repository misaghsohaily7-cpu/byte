import * as React from "react"

import { cn } from "@/lib/utils"

export interface ImageCardProps extends React.ComponentProps<"figure"> {
  imageUrl: string
  caption: React.ReactNode
  alt?: string
}

/** Neobrutalist framed media card with caption footer. */
function ImageCard({
  imageUrl,
  caption,
  alt = "",
  className,
  children,
  ...props
}: ImageCardProps) {
  return (
    <figure
      data-slot="image-card"
      className={cn(
        "w-[250px] max-w-full overflow-hidden rounded-base border-2 border-border bg-main font-base text-main-foreground shadow-shadow",
        className
      )}
      {...props}
    >
      <img
        className="aspect-4/3 h-auto w-full object-cover"
        width={500}
        height={375}
        loading="lazy"
        decoding="async"
        src={imageUrl}
        alt={alt}
      />
      <figcaption className="border-t-2 border-border p-4 font-heading">
        {caption}
        {children}
      </figcaption>
    </figure>
  )
}

export { ImageCard }
