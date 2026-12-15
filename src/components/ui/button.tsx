import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const pressableVariants = [
  "default",
  "main",
  "neutral",
  "success",
  "mustard",
  "ink",
  "destructive",
  "outline",
  "secondary",
] as const

const buttonVariants = cva(
  "inline-flex min-h-11 max-w-full shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-normal break-words leading-snug rounded-base border-2 px-4 py-2 font-mono text-xs font-heading uppercase tracking-widest text-center outline-none transition-[transform,box-shadow,background-color,border-color,color] duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "border-border bg-brand-deep text-surface hover:bg-brand",
        main:
          "border-border bg-main text-main-foreground hover:bg-amber",
        noShadow:
          "border-border bg-main text-main-foreground shadow-none hover:bg-amber hover:shadow-none",
        neutral:
          "border-border bg-surface text-foreground hover:bg-surface-dim data-[state=open]:bg-mustard data-[state=open]:text-ink-on-accent",
        reverse:
          "pressable-reverse border-border bg-main text-main-foreground hover:bg-main",
        success:
          "border-border bg-leaf-deep text-surface hover:bg-leaf",
        mustard:
          "border-border bg-mustard text-ink-on-accent hover:bg-amber hover:text-ink-on-accent",
        ink:
          "border-border bg-ink text-cream hover:bg-ink/90 hover:text-cream",
        destructive:
          "border-border bg-surface text-brand-deep hover:bg-brand-deep hover:text-surface",
        outline:
          "border-border bg-surface text-foreground hover:bg-surface-dim data-[state=open]:bg-mustard data-[state=open]:text-ink-on-accent",
        secondary:
          "border-border bg-surface-dim text-foreground hover:bg-surface data-[state=open]:bg-mustard data-[state=open]:text-ink-on-accent",
        ghost:
          "border-transparent bg-transparent shadow-none text-foreground hover:bg-surface-dim hover:shadow-none",
        link: "min-h-0 border-transparent bg-transparent px-0 py-0 text-foreground shadow-none transition-colors duration-100 hover:text-brand-deep hover:underline hover:shadow-none",
      },
      size: {
        default: "h-auto min-h-11 has-[>svg]:px-3",
        xs: "h-auto min-h-8 gap-1 px-2.5 py-1 text-[10px] tracking-wider",
        sm: "h-auto min-h-[38px] gap-1.5 px-3 py-1.5 text-[11px] tracking-wider has-[>svg]:px-2.5",
        lg: "h-auto min-h-12 px-8 py-2.5 text-sm has-[>svg]:px-5",
        icon: "size-11 min-h-11 p-0",
        "icon-sm": "size-9 min-h-9 p-0",
        "icon-xs": "size-8 min-h-8 p-0",
      },
    },
    compoundVariants: [
      {
        variant: [...pressableVariants],
        size: ["default", "lg"],
        class: "pressable",
      },
      {
        variant: [...pressableVariants],
        size: ["xs", "sm", "icon", "icon-sm", "icon-xs"],
        class: "pressable-sm",
      },
    ],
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
