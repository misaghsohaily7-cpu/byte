"use client";

import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Tone = "primary" | "secondary" | "success" | "mustard" | "ghost";

/**
 * Physical retro key: 2px ink border + hard 4px offset shadow.
 * On press it translates (2px, 2px) and the shadow shrinks — the drawn
 * bottom edge stays pinned at +4px (see .btn-key in globals.css).
 * Motion runs on the token clock (--dur-key release / --dur-press press,
 * D1) and collapses to 1ms under prefers-reduced-motion.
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

export function RetroButton({ tone = "primary", className, type, ...props }: RetroButtonProps) {
  return (
    <Button
      type={type ?? "button"}
      className={cn(
        "btn-key rounded-none border-2 border-ink font-bold",
        toneClasses[tone],
        className,
      )}
      {...props}
    />
  );
}
