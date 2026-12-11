import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const surfaceVariants = cva("rounded-base text-foreground", {
  variants: {
    variant: {
      raised: "surface-raised",
      "raised-sm": "surface-raised-sm",
      "raised-lg": "surface-raised-lg",
      "raised-xl": "surface-raised-xl",
      flat: "surface-flat",
      inset: "surface-inset",
      muted: "surface-muted",
      dashed: "surface-dashed",
      main: "border-2 border-border bg-main text-main-foreground shadow-shadow",
    },
    interactive: {
      true: "hover-lift card-hover cursor-pointer",
      false: "",
    },
  },
  defaultVariants: {
    variant: "raised",
    interactive: false,
  },
});

export interface SurfaceProps
  extends React.ComponentProps<"div">,
    VariantProps<typeof surfaceVariants> {
  asChild?: boolean;
}

/** Shared Neobrutalism frame for cards, panels and inset content surfaces. */
function Surface({
  asChild = false,
  className,
  interactive,
  variant,
  ...props
}: SurfaceProps) {
  const Comp = asChild ? Slot : "div";

  return (
    <Comp
      data-slot="surface"
      data-pixel-click={interactive === true ? "surface" : undefined}
      className={cn(surfaceVariants({ variant, interactive }), className)}
      {...props}
    />
  );
}

export { Surface, surfaceVariants };
