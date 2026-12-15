"use client"

import * as React from "react"
import * as ProgressPrimitive from "@radix-ui/react-progress"

import { cn } from "@/lib/utils"

function Progress({
  className,
  value,
  ...props
}: React.ComponentProps<typeof ProgressPrimitive.Root> & {
  value?: number
}) {
  const safe = Math.min(100, Math.max(0, value ?? 0))

  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={safe}
      className={cn(
        "relative h-4 w-full overflow-hidden rounded-base border-2 border-border bg-secondary-background",
        className
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className="h-full w-full flex-1 border-e-2 border-border bg-main transition-transform duration-100 ltr:-translate-x-[calc(100%-var(--progress-pct))] rtl:translate-x-[calc(100%-var(--progress-pct))]"
        style={
          {
            "--progress-pct": `${safe}%`,
          } as React.CSSProperties
        }
      />
    </ProgressPrimitive.Root>
  )
}

export { Progress }
