"use client";

import { useEffect, useState } from "react";

/**
 * Thin brand-red reading progress bar, pinned under the sticky header.
 * Grows from the START side (right in RTL, left in LTR).
 * rAF-throttled scroll listener — no layout thrash, lint-clean.
 */
export function ReadingProgress() {
  const [pct, setPct] = useState(0);

  useEffect(() => {
    let raf = 0;

    const update = () => {
      raf = 0;
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      setPct(max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0);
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
      className="no-print pointer-events-none fixed inset-x-0 top-16 z-40 h-1"
    >
      <div
        className="absolute inset-y-0 start-0 bg-brand transition-[width] duration-[var(--dur-key)] ease-linear"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
