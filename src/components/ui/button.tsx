import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex min-h-12 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-none border-2 border-ink px-4 py-2 font-mono text-xs font-bold uppercase tracking-widest text-center outline-none transition-colors disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "pressable bg-brand-deep text-surface hover:bg-brand-deep",
        success:
          "pressable bg-leaf-deep text-surface hover:bg-leaf-deep",
        mustard:
          "pressable bg-mustard text-ink-on-accent hover:bg-amber hover:text-ink-on-accent",
        destructive:
          "pressable bg-surface text-brand-deep hover:bg-brand-deep hover:text-surface",
        outline:
          "pressable bg-surface text-ink hover:bg-surface-dim",
        secondary:
          "pressable bg-surface text-ink hover:bg-surface-dim",
        ghost:
          "pressable bg-transparent text-ink hover:bg-surface-dim",
        link: "min-h-0 border-transparent bg-transparent px-0 py-0 text-ink shadow-none transition-colors hover:text-brand-deep hover:underline hover:shadow-none",
      },
      size: {
        default: "h-12 has-[>svg]:px-3",
        sm: "pressable-sm h-10 min-h-[38px] gap-1.5 px-3 text-[10px] tracking-wider has-[>svg]:px-2.5",
        lg: "h-12 px-6 has-[>svg]:px-4",
        icon: "pressable-sm size-12 min-h-12 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : "button"

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
