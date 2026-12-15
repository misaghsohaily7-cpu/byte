"use client"

import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"

import { cn } from "@/lib/utils"

function Tabs({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("flex flex-col gap-2 w-full", className)}
      {...props}
    />
  )
}

function TabsList({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        "inline-flex h-auto min-h-12 w-fit max-w-full items-center justify-center gap-1 rounded-base border-2 border-border bg-secondary-background p-1 text-foreground shadow-shadow",
        className
      )}
      {...props}
    />
  )
}

function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "inline-flex h-auto min-h-full max-w-full flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-base border-2 border-transparent bg-transparent px-3 py-1.5 font-mono text-xs font-heading uppercase tracking-wider whitespace-normal break-words text-center leading-snug text-foreground shadow-none transition-all duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:border-border data-[state=active]:bg-main data-[state=active]:text-main-foreground data-[state=active]:shadow-hard-xs [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn(
        "mt-2 flex-1 outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        className
      )}
      {...props}
    />
  )
}

export interface SegmentedTabOption<T extends string> {
  value: T
  label: React.ReactNode
  dir?: "rtl" | "ltr"
}

/**
 * Shared segmented switcher built on the Tabs family, matching the framed
 * Neobrutalism TabsList tray and active press feedback across calculators
 * and recipe unit controls.
 */
function SegmentedTabs<T extends string>({
  value,
  onValueChange,
  options,
  dir,
  ariaLabel,
  ariaLabelledBy,
  tone = "mustard",
  className,
  triggerClassName,
}: {
  value: T
  onValueChange: (value: T) => void
  options: readonly SegmentedTabOption<T>[]
  dir?: "rtl" | "ltr"
  ariaLabel?: string
  ariaLabelledBy?: string
  tone?: "mustard" | "vertical" | "ink"
  className?: string
  triggerClassName?: string
}) {
  const activeToneClass =
    tone === "vertical"
      ? "data-[state=active]:bg-[var(--vertical-primary)] data-[state=active]:text-[var(--vertical-text)]"
      : tone === "ink"
        ? "data-[state=active]:bg-ink data-[state=active]:text-cream"
        : "data-[state=active]:bg-mustard data-[state=active]:text-ink-on-accent"

  return (
    <Tabs
      dir={dir}
      value={value}
      onValueChange={(next) => onValueChange(next as T)}
      className={className}
    >
      <TabsList
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className="flex h-auto min-h-11 w-full flex-wrap items-stretch gap-1.5 rounded-base border-2 border-border bg-secondary-background p-1 shadow-hard-sm"
      >
        {options.map((opt) => (
          <TabsTrigger
            key={opt.value}
            value={opt.value}
            dir={opt.dir}
            className={cn(
              "min-h-10 min-w-0 flex-1 whitespace-normal break-words text-center leading-snug rounded-base border-2 border-transparent bg-transparent px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider shadow-none hover:bg-surface-dim data-[state=active]:border-border data-[state=active]:shadow-hard-xs sm:min-h-9",
              activeToneClass,
              triggerClassName,
            )}
          >
            {opt.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent, SegmentedTabs }
