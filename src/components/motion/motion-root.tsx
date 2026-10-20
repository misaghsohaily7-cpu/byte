"use client";

/**
 * MotionRoot (R6 STEP B) — invisible conductor for the lazy GSAP layer.
 * Mounted once inside PublicShell; re-runs on every client navigation so
 * freshly rendered pages get their reveals wired.
 *
 * 1) HERO ENTRANCE — home only: crumb → kicker → title → sub → CTAs →
 *    marquee, a tight staggered timeline (~0.5s total).
 * 2) SCROLL REVEALS — every [data-reveal] section fades/slides in ONCE,
 *    16px offset, when it first enters the viewport (ScrollTrigger).
 *
 * Progressive enhancement contract: content renders visible; if motion
 * is allowed the elements are hidden only when gsap has actually loaded
 * (import success proven), then revealed. Reduced-motion users and
 * failed imports keep a fully visible, static page.
 */

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import {
  loadMotion,
  loadScrollTrigger,
  prefersReducedMotion,
  type GsapContext,
} from "@/lib/motion";

export function MotionRoot() {
  const pathname = usePathname();

  useEffect(() => {
    if (prefersReducedMotion()) return;

    // The public shell mounts this conductor on every route. Most routes
    // have no GSAP targets, so avoid downloading GSAP + ScrollTrigger there.
    // Keep this check in the effect so it sees the freshly committed page
    // after each client navigation.
    const hasScrollReveals = Boolean(document.querySelector("[data-reveal]"));
    const hasHero = Boolean(document.querySelector("[data-hero='crumb']"));
    if (!hasScrollReveals && !hasHero) return;

    let cancelled = false;
    let ctx: GsapContext | undefined;

    loadMotion().then(async (gsap) => {
      if (!gsap || cancelled) return;
      if (hasScrollReveals && !(await loadScrollTrigger())) return;
      if (cancelled) return;

      ctx = gsap.context(() => {
        /* 1) hero entrance — only when the home hero markers exist */
        if (document.querySelector("[data-hero='crumb']")) {
          const tl = gsap.timeline({ defaults: { ease: "power3.out", duration: 0.3 } });
          tl.fromTo("[data-hero='crumb']", { opacity: 0, y: 14 }, { opacity: 1, y: 0 })
            .fromTo("[data-hero='kicker']", { opacity: 0, y: 12 }, { opacity: 1, y: 0 }, "-=0.16")
            .fromTo("[data-hero='title']", { opacity: 0, y: 14 }, { opacity: 1, y: 0 }, "-=0.18")
            .fromTo("[data-hero='sub']", { opacity: 0, y: 10 }, { opacity: 1, y: 0 }, "-=0.2")
            .fromTo("[data-hero='ctas']", { opacity: 0, y: 10 }, { opacity: 1, y: 0 }, "-=0.2");
          if (document.querySelector("[data-hero='marquee']")) {
            tl.fromTo("[data-hero='marquee']", { opacity: 0 }, { opacity: 1, duration: 0.25 }, "-=0.08");
          }
        }

        /* 2) scroll reveals — fade-slide, once, 16px */
        document.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
          gsap.fromTo(
            el,
            { opacity: 0, y: 16 },
            {
              opacity: 1,
              y: 0,
              duration: 0.55,
              ease: "power2.out",
              scrollTrigger: { trigger: el, start: "top 88%", once: true },
            },
          );
        });
      });
    });

    return () => {
      cancelled = true;
      ctx?.revert();
    };
  }, [pathname]);

  return null;
}
