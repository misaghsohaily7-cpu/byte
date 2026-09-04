"use client";

import { useTheme } from "@/components/system/theme-provider";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";

/**
 * THE SWITCH — BYTE identity conversion of a Minecraft pixel toggle
 * (R6 STEP A, re-toned warm night). Track: 2px ink border + 2px hard
 * shadow; light mode off=cream/on=mustard, dark mode off=#1F1914 (quiet
 * brown)/on=#8A6A34 (soft amber). The knob is a 16×16 CRUMB pixel sprite
 * (asleep in light, awake + star in dark), integer-scaled 2× and slid
 * with a pixel bounce.
 *
 * Visual state is pure CSS off [data-theme] (globals.css) — the inline
 * boot script paints the right skin before hydration, so this component
 * never flashes. JS provides role="switch" + aria-checked + persistence.
 * Keyboard operable by native <button> semantics; focus ring comes from
 * the global :focus-visible outline.
 */
export function ThemeSwitch({ className = "" }: { className?: string }) {
  const { theme, toggle } = useTheme();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={theme === "dark"}
      aria-label="حالت شب / Warm night mode"
      onClick={toggle}
      className={`theme-switch relative inline-flex h-12 w-[4.5rem] shrink-0 items-center border-2 border-ink shadow-hard-sm outline-ring/50 ${className}`}
    >
      <span aria-hidden className="theme-knob">
        <PixelCrumb
          variant="asleep"
          size={32}
          title=""
          className="theme-sprite-asleep"
        />
        <PixelCrumb
          variant="awake"
          size={32}
          title=""
          className="theme-sprite-awake"
        />
      </span>
    </button>
  );
}
