"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronUp } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { Button } from "@/components/ui/button";
import { UI } from "@/data/client";

/**
 * Square retro "scroll to top" key — appears after 600px of scroll.
 * Respects prefers-reduced-motion (jumps instantly instead of gliding).
 */
export function BackToTop() {
  const { isFa } = useLanguage();
  const common = UI.common as Record<string, string>;
  const [visible, setVisible] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let frame = 0;
    let settleTimer = 0;
    let lastHitTestAt = 0;

    const runHitTest = (button: HTMLButtonElement) => {
      lastHitTestAt = performance.now();
      const rect = button.getBoundingClientRect();
      const points = [
        [rect.left + rect.width / 2, rect.top + rect.height / 2],
        [rect.left + 4, rect.top + 4],
        [rect.right - 4, rect.top + 4],
        [rect.left + 4, rect.bottom - 4],
        [rect.right - 4, rect.bottom - 4],
      ];
      const covered = points.some(([x, y]) =>
        document.elementsFromPoint(x, y).some((element) => {
          if (button.contains(element)) return false;
          return Boolean(
            element.closest(
              'a, button, input, select, textarea, [role="button"], [role="link"], p, li, h1, h2, h3, h4, h5, h6, blockquote, figcaption, pre, td, th, .home-card-rail-item',
            ),
          );
        }),
      );
      setVisible(!covered);
    };

    const syncVisibility = () => {
      frame = 0;
      const button = buttonRef.current;
      if (window.scrollY <= 600 || !button) {
        if (settleTimer) {
          window.clearTimeout(settleTimer);
          settleTimer = 0;
        }
        setVisible(false);
        return;
      }

      const now = performance.now();
      if (now - lastHitTestAt >= 120) {
        runHitTest(button);
      }
      if (settleTimer) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        settleTimer = 0;
        const current = buttonRef.current;
        if (!current || window.scrollY <= 600) {
          setVisible(false);
          return;
        }
        runHitTest(current);
      }, 140);
    };
    const scheduleVisibilitySync = () => {
      if (!frame) frame = window.requestAnimationFrame(syncVisibility);
    };

    scheduleVisibilitySync();
    window.addEventListener("scroll", scheduleVisibilitySync, { passive: true });
    window.addEventListener("resize", scheduleVisibilitySync, { passive: true });
    return () => {
      window.removeEventListener("scroll", scheduleVisibilitySync);
      window.removeEventListener("resize", scheduleVisibilitySync);
      if (frame) window.cancelAnimationFrame(frame);
      if (settleTimer) window.clearTimeout(settleTimer);
    };
  }, []);

  function scrollTop() {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }

  return (
    <Button
      ref={buttonRef}
      type="button"
      variant="mustard"
      size="icon"
      onClick={scrollTop}
      aria-label={isFa ? common.to_top_fa : common.to_top_en}
      className={`no-print back-to-top-key fixed bottom-4 end-4 z-40 size-12 max-md:start-4 max-md:end-auto max-md:bottom-[calc(86px+env(safe-area-inset-bottom))] ${
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"
      }`}
    >
      <ChevronUp className="h-5 w-5" aria-hidden />
    </Button>
  );
}
