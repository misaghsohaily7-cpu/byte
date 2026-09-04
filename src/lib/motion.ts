"use client";

/**
 * BYTE MOTION (R6 STEP B) — the lazy GSAP gateway.
 *
 * The initial JS bundle never carries gsap: every consumer awaits
 * loadMotion(), which dynamically imports gsap + ScrollTrigger exactly
 * once and registers the plugin. If the import fails the helpers resolve
 * to null and every call-site becomes a no-op — content is never lost
 * to a failed animation library.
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

export function loadMotion(): Promise<Motion | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (!loader) {
    loader = Promise.all([import("gsap"), import("gsap/ScrollTrigger")])
      .then(([g, st]) => {
        const inst = g.gsap ?? (g as unknown as { default: Motion }).default;
        inst.registerPlugin(st.ScrollTrigger);
        return inst;
      })
      .catch(() => null);
  }
  return loader;
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/* CRUMB-burst palette — mustard · brand red · crust · cream. Same
   family in both themes; transient decoration, so no token gymnastics. */
const BURST_COLORS = ["#f2b72e", "#e8432d", "#7a4a2b", "#efe6d8"] as const;

/**
 * PIXEL BURST — the signature favorite interaction. 12 chunky squares
 * detonate from the anchor's center, fly outward and vanish (~320ms).
 * The layer is position:fixed + pointer-events:none, so layout, scroll
 * and input are never touched; it removes itself when done.
 */
export async function pixelBurst(anchor: HTMLElement | null): Promise<void> {
  if (!anchor || prefersReducedMotion()) return;
  const gsap = await loadMotion();
  if (!gsap || !anchor.isConnected) return;

  const rect = anchor.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;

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
    duration: 0.32,
    ease: "power2.out",
    onComplete: () => layer.remove(),
  });
}

export type { Motion, GsapContext };
