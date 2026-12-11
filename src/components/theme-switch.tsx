"use client";

import { useTheme } from "@/components/system/theme-provider";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";

/**
 * THE SWITCH — BYTE identity conversion of a Minecraft pixel toggle
 * (R6 STEP A, re-toned warm night). Track: 2px ink border + 2px hard
 * shadow; light mode off=cream/on=mustard, dark mode off=#302820 (quiet
 * cocoa)/on=#80673D (muted amber). A 20px CRUMB sprite acts as the knob
 * (asleep in light, awake + star in dark) and slides with a pixel bounce.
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
      title="حالت شب و روز / Day and night mode"
      onClick={toggle}
      className={`theme-switch pressable-sm relative inline-flex h-11 min-h-11 w-12 shrink-0 items-center rounded-base border-2 border-border md:h-10 md:min-h-10 ${className}`}
    >
      <span aria-hidden className="theme-knob">
        <PixelCrumb
          variant="asleep"
          size={20}
          title=""
          className="theme-sprite-asleep"
        />
        <PixelCrumb
          variant="awake"
          size={20}
          title=""
          className="theme-sprite-awake"
        />
      </span>
    </button>
  );
}
