"use client";

import { useEffect, useRef } from "react";

/**
 * Thin brand-red reading progress bar, pinned under the sticky header.
 * Grows from the START side (right in RTL, left in LTR).
 * rAF-throttled scroll listener — updates DOM width via ref with zero React re-renders.
 */
export function ReadingProgress() {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let raf = 0;
    let lastPct = -1;

    const update = () => {
      raf = 0;
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const pct = max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0;
      const rounded = Math.round(pct * 10) / 10;
      if (rounded === lastPct) return;
      lastPct = rounded;
      if (barRef.current) barRef.current.style.width = `${rounded}%`;
    };

    // defer first measurement off the effect body (also covers restored scroll)
    raf = requestAnimationFrame(update);

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div
      aria-hidden
      className="no-print pointer-events-none fixed inset-x-0 top-[var(--site-header-h)] z-40 h-1.5 border-b border-border/30 bg-cream/60"
    >
      <div
        ref={barRef}
        className="absolute inset-y-0 start-0 bg-brand transition-[width] duration-[var(--dur-key)] ease-linear"
        style={{ width: "0%" }}
      />
    </div>
  );
}
