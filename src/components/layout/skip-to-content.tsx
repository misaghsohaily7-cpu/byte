"use client";

/**
 * A11y skip link — focuses the main content wrapper.
 * Implemented as a button (NOT href="#id") so it can never fight the
 * router URL (an anchor hash change would pollute real paths).
 */
export function SkipToContent() {
  return (
    <button
      type="button"
      onClick={() => {
        const main = document.getElementById("byte-main");
        main?.focus();
        main?.scrollIntoView({ block: "start" });
      }}
      className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-[60] focus:cursor-pointer focus:border-2 focus:border-border focus:bg-brand-deep focus:px-3 focus:py-2 focus:font-mono focus:text-xs focus:font-bold focus:text-surface"
    >
      SKIP TO CONTENT
    </button>
  );
}
