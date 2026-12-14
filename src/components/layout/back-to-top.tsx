"use client";

import { useEffect, useState } from "react";
import { ChevronUp } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import { cn } from "@/lib/utils";

/**
 * Square retro "scroll to top" key — appears with hysteresis above 520px and fades
 * smoothly on GPU opacity/transform without flickering over cards or text.
 */
export function BackToTop() {
  const { isFa } = useLanguage();
  const common = UI.common as Record<string, string>;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let frame = 0;

    const syncVisibility = () => {
      frame = 0;
      const y = window.scrollY;
      setVisible((prev) => (prev ? y > 420 : y > 520));
    };

    const scheduleSync = () => {
      if (!frame) frame = window.requestAnimationFrame(syncVisibility);
    };

    syncVisibility();
    window.addEventListener("scroll", scheduleSync, { passive: true });
    return () => {
      window.removeEventListener("scroll", scheduleSync);
      if (frame) window.cancelAnimationFrame(frame);
    };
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
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      className={cn(
        "no-print fixed bottom-4 end-4 z-30 inline-flex size-12 cursor-pointer items-center justify-center rounded-base border-2 border-border bg-mustard text-ink-on-accent shadow-hard-sm transition-[opacity,transform] duration-200 ease-out will-change-[opacity,transform] hover:bg-amber focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none max-md:start-3 max-md:end-auto max-md:bottom-[calc(76px+env(safe-area-inset-bottom))] max-md:size-10",
        visible
          ? "translate-y-0 scale-100 opacity-100"
          : "pointer-events-none translate-y-2 scale-95 opacity-0",
      )}
    >
      <ChevronUp className="h-5 w-5" aria-hidden />
    </button>
  );
}
