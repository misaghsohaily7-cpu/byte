"use client";

import { useEffect, useState } from "react";
import { ChevronUp } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";

/**
 * Square retro "scroll to top" key — appears after 600px of scroll.
 * Respects prefers-reduced-motion (jumps instantly instead of gliding).
 */
export function BackToTop() {
  const { isFa } = useLanguage();
  const common = UI.common as Record<string, string>;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 600);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function scrollTop() {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }

  return (
    <button
      type="button"
      onClick={scrollTop}
      aria-label={isFa ? common.to_top_fa : common.to_top_en}
      className={`pressable back-to-top-key fixed bottom-4 end-4 z-40 flex h-12 w-12 items-center justify-center border-2 border-cream bg-ink text-cream hover:border-mustard hover:bg-mustard hover:text-ink focus-visible:outline-brand max-md:bottom-[calc(86px+env(safe-area-inset-bottom))] ${
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"
      }`}
    >
      <ChevronUp className="h-5 w-5" aria-hidden />
    </button>
  );
}
