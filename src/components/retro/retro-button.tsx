"use client";

import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Tone = "primary" | "secondary" | "success" | "mustard" | "ghost";

/**
 * Physical retro key: 2px ink border + hard shadow — THE canonical press
 * physics (R1/P4): rest 4px → hover (−2,−2)+6 → active (2,2)+2 with the
 * drawn shadow edge pinned (`.pressable` / `.pressable-sm` in globals.css).
 * Motion runs on the token clock (--dur-key release / --dur-press press)
 * and collapses under prefers-reduced-motion.
 */
const toneClasses: Record<Tone, string> = {
  primary: "bg-brand text-surface hover:bg-brand-deep",
  secondary: "bg-surface text-ink hover:bg-surface-dim",
  success: "bg-leaf text-surface hover:bg-leaf-deep",
  mustard: "bg-mustard text-ink hover:bg-mustard/90",
  ghost: "bg-transparent text-ink hover:bg-surface-dim",
};

export interface RetroButtonProps extends ComponentProps<typeof Button> {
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
      className={cn(
        "rounded-none border-2 border-ink font-bold",
        /* icon keys get the SM press physics, full keys the 4px one */
        size === "icon" ? "pressable-sm" : "pressable",
        toneClasses[tone],
        className,
      )}
      {...props}
    />
  );
}
