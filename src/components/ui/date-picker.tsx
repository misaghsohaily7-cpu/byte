"use client"

import * as React from "react"
import { format } from "date-fns"
import { Calendar as CalendarIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

export interface DatePickerProps {
  date?: Date
  onSelect?: (date: Date | undefined) => void
  placeholder?: string
  disabled?: boolean
  className?: string
  locale?: string
}

/** Neobrutalist Date Picker pairing Popover + Calendar. */
function DatePicker({
  date,
  onSelect,
  placeholder = "Pick a date",
  disabled = false,
  className,
  locale,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false)

  const label = React.useMemo(() => {
    if (!date) return placeholder
    if (locale) {
      return new Intl.DateTimeFormat(locale, {
        year: "numeric",
        month: "short",
        day: "numeric",
      }).format(date)
    }
    return format(date, "PPP")
  }, [date, locale, placeholder])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="neutral"
          disabled={disabled}
          className={cn(
            "h-11 w-full max-w-[280px] justify-start text-start font-base normal-case tracking-normal",
            !date && "text-ink-soft",
            className
          )}
        >
          <CalendarIcon className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{label}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={date}
          onSelect={(next) => {
            onSelect?.(next)
            setOpen(false)
          }}
          className="border-0 shadow-none"
        />
      </PopoverContent>
    </Popover>
  )
}

export { DatePicker }
