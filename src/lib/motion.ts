"use client";

/**
 * BYTE MOTION (R6 STEP B) — the lazy GSAP gateway.
 *
 * The initial JS bundle never carries gsap: consumers await loadMotion(),
 * which imports the core only when an animation is needed. ScrollTrigger
 * is a separate lazy chunk for scroll reveals. If an import fails, helpers
 * resolve to null and every call-site becomes a no-op — content is never
 * lost to a failed animation library.
 *
 * Division of labor (owner rule): hover states and simple transitions
 * stay CSS; GSAP only does entrances, scroll reveals, the favorite
 * pixel burst and comment slide-ins. prefers-reduced-motion disables
 * ALL of it (CSS already has its own global kill-switch).
 */

import type { gsap } from "gsap";

type Motion = typeof gsap;
type GsapContext = ReturnType<Motion["context"]>;

let loader: Promise<Motion | null> | null = null;
let scrollTriggerLoader: Promise<boolean> | null = null;

export function loadMotion(): Promise<Motion | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (!loader) {
    loader = import("gsap")
      .then((g) => {
        const inst = g.gsap ?? (g as unknown as { default: Motion }).default;
        return inst;
      })
      .catch(() => null);
  }
  return loader;
}

/** Load the scroll plugin only on routes that contain scroll-reveal targets. */
export function loadScrollTrigger(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (!scrollTriggerLoader) {
    scrollTriggerLoader = Promise.all([loadMotion(), import("gsap/ScrollTrigger")])
      .then(([gsap, plugin]) => {
        if (!gsap) return false;
        gsap.registerPlugin(plugin.ScrollTrigger);
        return true;
      })
      .catch(() => false);
  }
  return scrollTriggerLoader;
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/* D1 — CRUMB-burst palette: the SIX owner colors (ink · crust · bread ·
   mustard · leaf · brand). Transient decoration on a fixed layer, so the
   art colors stay literal; same family in both themes. */
const BURST_COLORS = [
  "#211A12", // ink
  "#7A4A2B", // crust
  "#FFFDF6", // bread
  "#F2B72E", // mustard
  "#2E9C5C", // leaf
  "#E8432D", // brand red
] as const;

/**
 * PIXEL BURST — the signature favorite interaction. 12 chunky squares
 * (5/7/9px) detonate from the anchor's center, fly outward and vanish.
 * D1: duration locked to the --dur-burst token (520ms — mirrored here
 * because GSAP tweens live in JS; prefers-reduced-motion never reaches
 * this code anyway) and the palette is the six owner colors.
 * The layer is position:fixed + pointer-events:none, so layout, scroll
 * and input are never touched; it removes itself when done.
 */
export async function pixelBurst(anchor: HTMLElement | null): Promise<void> {
  if (!anchor || prefersReducedMotion()) return;
  // Capture the click point before awaiting the lazy GSAP chunk. Some callers
  // replace their trigger immediately (e.g. ADD TO CART becomes a stepper),
  // but the burst should still launch from the original button position.
  const rect = anchor.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;

  const gsap = await loadMotion();
  if (!gsap) return;

  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.style.cssText =
    "position:fixed;inset:0;pointer-events:none;z-index:60;overflow:hidden";

  const COUNT = 12;
  const parts: HTMLDivElement[] = [];
  for (let i = 0; i < COUNT; i++) {
    const p = document.createElement("div");
    const size = 5 + (i % 3) * 2; // 5 / 7 / 9px pixel squares
    p.style.cssText = `position:absolute;left:${cx}px;top:${cy}px;width:${size}px;height:${size}px;background:${BURST_COLORS[i % BURST_COLORS.length]};image-rendering:pixelated`;
    layer.appendChild(p);
    parts.push(p);
  }
  document.body.appendChild(layer);

  const step = (Math.PI * 2) / COUNT;
  gsap.to(parts, {
    // deterministic outward ring with a slight twist — chunky, not confetti
    x: (i) => Math.cos(step * i + 0.35) * (28 + (i % 4) * 11),
    y: (i) => Math.sin(step * i + 0.35) * (28 + (i % 4) * 11) - 6,
    opacity: 0,
    duration: 0.52, // = --dur-burst (520ms)
    ease: "power2.out",
    onComplete: () => layer.remove(),
  });
}

export type { Motion, GsapContext };
