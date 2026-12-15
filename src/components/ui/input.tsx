import * as React from "react"

import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-11 w-full min-w-0 rounded-base border-2 border-border bg-secondary-background px-3 py-2 text-sm font-base text-foreground outline-none placeholder:text-ink-soft transition-colors duration-100 file:border-0 file:bg-transparent file:font-mono file:text-xs file:font-heading file:uppercase selection:bg-main selection:text-main-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-brand-deep",
        className
      )}
      {...props}
    />
  )
}

export { Input }
