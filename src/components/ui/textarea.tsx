import * as React from "react"

import { cn } from "@/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-24 w-full rounded-none border-2 border-ink bg-cream px-3 py-2 text-sm text-ink shadow-hard-sm outline-none placeholder:text-ink-soft transition-colors selection:bg-mustard selection:text-ink-on-accent disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:border-brand-deep",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
