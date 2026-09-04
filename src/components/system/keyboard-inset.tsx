"use client";

/**
 * KEYBOARD INSET REPORTER (R6 STEP C) — invisible, mounted once in the
 * root layout (public + admin share it). Watches visualViewport and
 * writes the on-screen keyboard's height into --byte-kb on <html>; the
 * .kb-aware forms (comment composer, admin editors) grow their bottom
 * padding by that inset while a field is focused, so submit keys stay
 * reachable above the keyboard. Writes a CSS variable ONLY — zero
 * visual effect of its own, safe on every surface.
 */

import { useEffect } from "react";

export function KeyboardInsetReporter() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const update = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      root.style.setProperty("--byte-kb", `${Math.round(kb)}px`);
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      root.style.removeProperty("--byte-kb");
    };
  }, []);

  return null;
}
