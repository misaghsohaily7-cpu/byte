import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex max-w-full shrink-0 items-center justify-center gap-1 whitespace-normal break-words text-center rounded-base border-2 border-border font-mono font-semibold uppercase tracking-wider leading-snug transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 [&>svg]:pointer-events-none [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-main text-main-foreground",
        neutral: "bg-secondary-background text-foreground",
        muted: "bg-surface-dim text-ink-soft",
        brand: "border-brand-deep bg-brand/10 text-brand-deep",
        success: "border-leaf-deep bg-leaf/10 text-leaf-deep",
        mustard: "bg-mustard text-ink-on-accent",
        solidBrand: "bg-brand-deep text-surface",
        solidLeaf: "bg-leaf-deep text-surface",
        vertical: "bg-[var(--vertical-primary)] text-[var(--vertical-text)]",
        verticalMuted: "bg-[var(--vertical-muted)] text-ink",
        outline: "bg-secondary-background text-foreground",
      },
      size: {
        default: "min-h-7 px-2.5 py-1 text-xs [&>svg]:size-3.5",
        sm: "min-h-6 px-2 py-0.5 text-[11px] [&>svg]:size-3",
        xs: "min-h-5 px-1.5 py-0.5 text-[10px] [&>svg]:size-3",
      },
    },
    defaultVariants: { variant: "neutral", size: "default" },
  },
);

export interface BadgeProps
  extends React.ComponentProps<"span">,
    VariantProps<typeof badgeVariants> {
  asChild?: boolean;
}

/** Shared Neobrutalism label frame for metadata, status and compact counters. */
function Badge({ className, variant, size, asChild = false, ...props }: BadgeProps) {
  const Comp = asChild ? Slot : "span";
  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant, size }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
