import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex max-w-full shrink-0 items-center gap-1 border-2 border-ink px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest",
  {
    variants: {
      variant: {
        neutral: "bg-surface-dim text-ink-soft",
        brand: "border-brand-deep bg-brand/10 text-brand-deep",
        success: "border-leaf-deep bg-leaf/10 text-leaf-deep",
        mustard: "border-mustard bg-mustard text-ink-on-accent",
        solidBrand: "bg-brand-deep text-surface",
        solidLeaf: "bg-leaf-deep text-surface",
        vertical: "bg-[var(--vertical-primary)] text-[var(--vertical-text)]",
        verticalMuted: "bg-[var(--vertical-muted)] text-ink",
        outline: "bg-surface text-ink",
      },
    },
    defaultVariants: { variant: "neutral" },
  },
);

export interface BadgeProps
  extends React.ComponentProps<"span">,
    VariantProps<typeof badgeVariants> {}

/** Shared BYTE label frame for metadata, state and compact status chips. */
function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
