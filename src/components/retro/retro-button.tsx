"use client";

import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";

type Tone = "primary" | "secondary" | "success" | "mustard" | "ghost";

/**
 * Physical retro key: 2px ink border + hard shadow — THE canonical press
 * physics (R1/P4): rest 4px → hover (−2,−2)+6 → active (2,2)+2 with the
 * drawn shadow edge pinned (`.pressable` / `.pressable-sm` in globals.css).
 * Motion runs on the token clock (--dur-key release / --dur-press press)
 * and collapses under prefers-reduced-motion.
 */
const toneVariants = {
  primary: "default",
  secondary: "outline",
  success: "success",
  mustard: "mustard",
  ghost: "ghost",
};

export interface RetroButtonProps extends Omit<ComponentProps<typeof Button>, "variant"> {
  tone?: Tone;
}

export function RetroButton({
  tone = "primary",
  size,
  className,
  type,
  ...props
}: RetroButtonProps) {
  return (
    <Button
      type={type ?? "button"}
      size={size}
      variant={toneVariants[tone] as ComponentProps<typeof Button>["variant"]}
      className={className}
      {...props}
    />
  );
}
