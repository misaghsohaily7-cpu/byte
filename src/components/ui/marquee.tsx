import * as React from "react"

import { cn } from "@/lib/utils"

function Marquee({
  items,
  className,
}: {
  items: React.ReactNode[]
  className?: string
}) {
  return (
    <div
      data-slot="marquee"
      dir="ltr"
      className={cn(
        "relative flex w-full overflow-x-hidden border-y-2 border-border bg-secondary-background font-base text-foreground",
        className
      )}
    >
      <div className="animate-nb-marquee whitespace-nowrap py-6">
        {items.map((item, index) => (
          <span key={`m1-${index}`} className="mx-4 text-xl font-heading sm:text-2xl">
            {item}
          </span>
        ))}
      </div>

      <div
        aria-hidden="true"
        className="animate-nb-marquee2 absolute top-0 whitespace-nowrap py-6"
      >
        {items.map((item, index) => (
          <span key={`m2-${index}`} className="mx-4 text-xl font-heading sm:text-2xl">
            {item}
          </span>
        ))}
      </div>
    </div>
  )
}

export { Marquee }
