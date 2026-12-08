import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex min-h-11 max-w-full shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-normal break-words leading-snug rounded-base border-2 border-border px-4 py-2 font-mono text-xs font-heading uppercase tracking-widest text-center outline-none transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "pressable bg-brand-deep text-surface hover:bg-brand-deep",
        main:
          "pressable bg-main text-main-foreground hover:bg-main",
        noShadow:
          "bg-main text-main-foreground shadow-none hover:bg-amber",
        neutral:
          "pressable bg-secondary-background text-foreground hover:bg-surface-dim data-[state=open]:bg-mustard data-[state=open]:text-ink-on-accent",
        reverse:
          "pressable-reverse bg-main text-main-foreground hover:bg-main",
        success:
          "pressable bg-leaf-deep text-surface hover:bg-leaf-deep",
        mustard:
          "pressable bg-mustard text-ink-on-accent hover:bg-amber hover:text-ink-on-accent",
        ink:
          "pressable bg-ink text-cream hover:bg-ink/90 hover:text-cream",
        destructive:
          "pressable bg-secondary-background text-brand-deep hover:bg-brand-deep hover:text-surface",
        outline:
          "pressable bg-secondary-background text-foreground hover:bg-surface-dim data-[state=open]:bg-mustard data-[state=open]:text-ink-on-accent",
        secondary:
          "pressable bg-secondary-background text-foreground hover:bg-surface-dim data-[state=open]:bg-mustard data-[state=open]:text-ink-on-accent",
        ghost:
          "pressable bg-transparent text-foreground hover:bg-surface-dim",
        link: "min-h-0 border-transparent bg-transparent px-0 py-0 text-foreground shadow-none transition-colors hover:text-brand-deep hover:underline hover:shadow-none",
      },
      size: {
        default: "h-auto min-h-11 has-[>svg]:px-3",
        xs: "pressable-sm h-auto min-h-8 gap-1 px-2.5 py-1 text-[10px] tracking-wider",
        sm: "pressable-sm h-auto min-h-[38px] gap-1.5 px-3 py-1.5 text-[11px] tracking-wider has-[>svg]:px-2.5",
        lg: "h-auto min-h-12 px-8 py-2.5 text-sm has-[>svg]:px-5",
        icon: "pressable-sm size-11 min-h-11 p-0",
        "icon-sm": "pressable-sm size-9 min-h-9 p-0",
        "icon-xs": "pressable-sm size-8 min-h-8 p-0",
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
