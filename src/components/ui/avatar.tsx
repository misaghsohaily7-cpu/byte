"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

function Avatar({
  className,
  shape = "circle",
  ...props
}: React.ComponentProps<"span"> & {
  shape?: "circle" | "square"
}) {
  return (
    <span
      data-slot="avatar"
      className={cn(
        "relative flex size-10 shrink-0 overflow-hidden border-2 border-border shadow-hard-sm",
        shape === "square" ? "rounded-base" : "rounded-full",
        className
      )}
      {...props}
    />
  )
}

function AvatarImageInner({
  className,
  alt = "",
  src,
  width = 40,
  height = 40,
  loading = "lazy",
  decoding = "async",
  onError,
  ...props
}: React.ComponentProps<"img">) {
  const [failed, setFailed] = React.useState(false)

  if (!src || failed) return null

  return (
    <img
      data-slot="avatar-image"
      src={src}
      alt={alt}
      width={width}
      height={height}
      loading={loading}
      decoding={decoding}
      onError={(event) => {
        setFailed(true)
        onError?.(event)
      }}
      className={cn(
        "relative z-10 aspect-square size-full bg-secondary-background object-cover",
        className
      )}
      {...props}
    />
  )
}

function AvatarImage({ src, ...props }: React.ComponentProps<"img">) {
  if (!src) return null
  return (
    <AvatarImageInner
      key={typeof src === "string" ? src : "blob"}
      src={src}
      {...props}
    />
  )
}

function AvatarFallback({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="avatar-fallback"
      className={cn(
        "absolute inset-0 flex size-full items-center justify-center bg-secondary-background font-base text-foreground",
        className
      )}
      {...props}
    />
  )
}

export { Avatar, AvatarImage, AvatarFallback }
