import * as React from "react"
import { ChevronDown } from "lucide-react"

import { cn } from "@/lib/utils"

function NativeSelect({
  className,
  children,
  ...props
}: React.ComponentProps<"select">) {
  return (
    <div data-slot="native-select-wrapper" className="relative w-full min-w-0">
      <select
        data-slot="native-select"
        className={cn(
          "peer byte-dropdown-trigger flex h-11 w-full appearance-none rounded-base border-2 border-border bg-secondary-background ps-3 pe-9 text-sm font-base text-foreground outline-none transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-brand-deep",
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft transition-colors duration-100 peer-hover:text-ink-on-accent peer-disabled:text-ink-soft"
        aria-hidden
      />
    </div>
  )
}

export { NativeSelect }
