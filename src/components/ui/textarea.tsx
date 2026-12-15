import * as React from "react"

import { cn } from "@/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-[88px] w-full rounded-base border-2 border-border bg-secondary-background px-3 py-2 text-sm font-base text-foreground outline-none placeholder:text-ink-soft transition-colors duration-100 selection:bg-main selection:text-main-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-brand-deep",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
