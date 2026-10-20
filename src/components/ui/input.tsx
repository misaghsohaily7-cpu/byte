import * as React from "react"

import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-12 w-full min-w-0 rounded-none border-2 border-ink bg-cream px-3 py-2 text-sm text-ink shadow-hard-sm outline-none placeholder:text-ink-soft transition-colors file:border-0 file:bg-transparent file:font-mono file:text-xs file:font-bold file:uppercase selection:bg-mustard selection:text-ink-on-accent disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:border-brand-deep",
        className
      )}
      {...props}
    />
  )
}

export { Input }
