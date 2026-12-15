"use client"

import { ChevronLeft, ChevronRight } from "lucide-react"
import { DayPicker, type DayPickerProps } from "react-day-picker"

import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: DayPickerProps) {
  return (
    <DayPicker
      data-slot="calendar"
      showOutsideDays={showOutsideDays}
      className={cn(
        "rounded-base border-2 border-border bg-secondary-background p-3 font-base text-foreground shadow-shadow",
        className
      )}
      classNames={{
        months: "relative flex flex-col gap-4 sm:flex-row",
        month: "flex flex-col gap-4",
        month_caption: "flex h-9 items-center justify-center relative",
        caption_label: "text-sm font-heading",
        nav: "flex items-center justify-between gap-1",
        button_previous: cn(
          buttonVariants({ variant: "neutral", size: "icon" }),
          "absolute start-1 top-1 size-8 min-h-8 p-0"
        ),
        button_next: cn(
          buttonVariants({ variant: "neutral", size: "icon" }),
          "absolute end-1 top-1 size-8 min-h-8 p-0"
        ),
        month_grid: "w-full border-collapse space-y-1",
        weekdays: "flex",
        weekday:
          "w-9 font-mono text-[11px] font-heading uppercase text-ink-soft text-center",
        week: "mt-1.5 flex w-full",
        day: "relative p-0 text-center text-sm focus-within:z-20",
        day_button: cn(
          "inline-flex size-9 cursor-pointer items-center justify-center rounded-base border-2 border-transparent font-mono text-xs font-base transition-colors duration-100 hover:border-border hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        ),
        selected:
          "[&>button]:border-border [&>button]:bg-main [&>button]:font-heading [&>button]:text-main-foreground",
        today: "[&>button]:border-border [&>button]:bg-cream",
        outside: "opacity-45",
        disabled: "pointer-events-none opacity-35",
        range_start:
          "[&>button]:rounded-e-none [&>button]:bg-main [&>button]:text-main-foreground",
        range_middle:
          "[&>button]:rounded-none [&>button]:bg-main/30 [&>button]:text-foreground",
        range_end:
          "[&>button]:rounded-s-none [&>button]:bg-main [&>button]:text-main-foreground",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation, className: iconCls }) =>
          orientation === "left" ? (
            <ChevronLeft className={cn("size-4 rtl:rotate-180", iconCls)} />
          ) : (
            <ChevronRight className={cn("size-4 rtl:rotate-180", iconCls)} />
          ),
      }}
      {...props}
    />
  )
}

export { Calendar }
