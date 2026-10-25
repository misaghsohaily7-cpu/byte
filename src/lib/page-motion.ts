"use client";

import { animateMotion, prefersReducedMotion } from "@/lib/motion";

/** Observe sections once; cancel all active motion when the route unmounts. */
export function startPageMotion(root: Document = document): () => void {
  if (prefersReducedMotion()) return () => {};
  const active = new Set<Animation>();
  const pending = new Set(root.querySelectorAll<HTMLElement>("[data-reveal]"));
  let observer: IntersectionObserver | undefined;
  let stopped = false;
  const track = (element: HTMLElement, offset: number, duration: number, delay = 0) => {
    if (stopped) return;
    const animation = animateMotion(element, [
      { opacity: 0, transform: `translateY(${offset}px)` },
      { opacity: 1, transform: "translateY(0)" },
    ], { duration, delay, easing: "cubic-bezier(0.165, 0.84, 0.44, 1)" });
    if (!animation) return;
    active.add(animation);
    void animation.finished.then(() => active.delete(animation), () => active.delete(animation));
  };
  const refreshObserver = () => {
    observer?.disconnect();
    if (stopped || pending.size === 0) return;
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || !pending.delete(entry.target as HTMLElement)) continue;
        observer?.unobserve(entry.target);
        track(entry.target as HTMLElement, 16, 550);
      }
    }, { rootMargin: `0px 0px -${Math.round(window.innerHeight * 0.12)}px 0px`, threshold: 0 });
    pending.forEach((el) => observer?.observe(el));
  };
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  const stop = () => {
    stopped = true;
    observer?.disconnect();
    window.removeEventListener("resize", refreshObserver);
    active.forEach((animation) => animation.cancel());
    active.clear();
  };

  // Match the existing staggered hero sequence without retaining transforms.
  if (root.querySelector("[data-hero='crumb']")) {
    const hero = [
      ["crumb", 14, 0], ["kicker", 12, 140], ["title", 14, 260],
      ["sub", 10, 360], ["ctas", 10, 460], ["marquee", 0, 680],
    ] as const;
    for (const [name, offset, delay] of hero) {
      root.querySelectorAll<HTMLElement>(`[data-hero='${name}']`).forEach((el) => {
        track(el, offset, name === "marquee" ? 250 : 300, delay);
      });
    }
  }

  // Progressive enhancement: without the observer every section stays visible.
  if (typeof IntersectionObserver !== "undefined" && pending.size > 0) {
    refreshObserver();
    window.addEventListener("resize", refreshObserver, { passive: true });
  }
  media.addEventListener("change", stop);
  return () => {
    media.removeEventListener("change", stop);
    stop();
  };
}
