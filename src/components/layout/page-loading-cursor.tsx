"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { SeasonalCursorGlyph } from "@/components/layout/seasonal-svg";
import { seasonalThemeIds, type SeasonalThemeId } from "@/lib/seasonal-themes";

const MINIMUM_VISIBLE_MS = 320;
const LOADING_FAILSAFE_MS = 12_000;
const PIXEL_COLORS = ["cooking", "health", "mustard", "brand", "crust", "blue"] as const;
const VALID_SEASONAL_IDS = new Set<string>(seasonalThemeIds);

function readActiveSeasonalTheme(): SeasonalThemeId {
  if (typeof document === "undefined") return "none";
  const attr = document.documentElement.getAttribute("data-seasonal");
  return attr && VALID_SEASONAL_IDS.has(attr) ? (attr as SeasonalThemeId) : "none";
}

function normalizedPath(path: string) {
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

function getNavigationPath(url: string, currentPath: string) {
  try {
    const target = new URL(url, window.location.href);
    if (target.origin !== window.location.origin) return null;
    const pathname = normalizedPath(target.pathname);
    if (!pathname || pathname === normalizedPath(currentPath)) return null;
    return pathname;
  } catch {
    return null;
  }
}

function isModifiedClick(event: MouseEvent) {
  return event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

/** Replaces the native pointer with BYTE's six-color mark (or seasonal motif) during route changes. */
export function PageLoadingCursor() {
  const pathname = usePathname();
  const cursorRef = useRef<HTMLSpanElement>(null);
  const currentPathRef = useRef(pathname);
  const sourcePathRef = useRef<string | null>(null);
  const startedAtRef = useRef(0);
  const finishTimerRef = useRef<number | null>(null);
  const failsafeTimerRef = useRef<number | null>(null);
  const [visible, setVisible] = useState(false);
  const [seasonalTheme, setSeasonalTheme] = useState<SeasonalThemeId>("none");

  useEffect(() => {
    currentPathRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    const syncSeasonal = () => {
      setSeasonalTheme(readActiveSeasonalTheme());
    };
    const raf = window.requestAnimationFrame(syncSeasonal);
    const observer = new MutationObserver(syncSeasonal);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-seasonal"],
    });
    window.addEventListener("byte:seasonal-change", syncSeasonal);
    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("byte:seasonal-change", syncSeasonal);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;

    const positionAt = (x: number, y: number) => {
      if (cursorRef.current) {
        cursorRef.current.style.transform = `translate3d(${x + 13}px, ${y + 13}px, 0)`;
      }
    };

    const stop = () => {
      if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
      if (failsafeTimerRef.current !== null) window.clearTimeout(failsafeTimerRef.current);
      finishTimerRef.current = null;
      failsafeTimerRef.current = null;
      sourcePathRef.current = null;
      root.removeAttribute("data-byte-page-loading");
      setVisible(false);
    };

    const begin = (nextPath: string, x?: number, y?: number) => {
      if (sourcePathRef.current) return;
      sourcePathRef.current = currentPathRef.current;
      startedAtRef.current = Date.now();
      if (typeof x === "number" && typeof y === "number") positionAt(x, y);
      root.setAttribute("data-byte-page-loading", "true");
      setVisible(true);
      failsafeTimerRef.current = window.setTimeout(stop, LOADING_FAILSAFE_MS);
      if (nextPath === normalizedPath(currentPathRef.current)) stop();
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || isModifiedClick(event)) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest<HTMLAnchorElement>("a[href]");
      if (!anchor || anchor.hasAttribute("download") || anchor.dataset.noPageLoading !== undefined) return;
      const targetWindow = anchor.getAttribute("target");
      if (targetWindow && targetWindow !== "_self") return;
      const nextPath = getNavigationPath(anchor.href, currentPathRef.current);
      if (nextPath) begin(nextPath, event.clientX, event.clientY);
    };

    const onSubmit = (event: SubmitEvent) => {
      if (event.defaultPrevented || !(event.target instanceof HTMLFormElement)) return;
      const form = event.target;
      if (form.dataset.noPageLoading !== undefined || (form.target && form.target !== "_self")) return;
      const nextPath = getNavigationPath(form.action, currentPathRef.current);
      if (nextPath) begin(nextPath);
    };

    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);

    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
      if (failsafeTimerRef.current !== null) window.clearTimeout(failsafeTimerRef.current);
      root.removeAttribute("data-byte-page-loading");
    };
  }, []);

  useEffect(() => {
    if (!visible) return;
    const onPointerMove = (event: PointerEvent) => {
      if (cursorRef.current) {
        cursorRef.current.style.transform = `translate3d(${event.clientX + 13}px, ${event.clientY + 13}px, 0)`;
      }
    };
    document.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => document.removeEventListener("pointermove", onPointerMove);
  }, [visible]);

  useEffect(() => {
    const sourcePath = sourcePathRef.current;
    if (!sourcePath || normalizedPath(pathname) === normalizedPath(sourcePath)) return;

    if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
    const remaining = Math.max(0, MINIMUM_VISIBLE_MS - (Date.now() - startedAtRef.current));
    finishTimerRef.current = window.setTimeout(() => {
      if (sourcePathRef.current) {
        document.documentElement.removeAttribute("data-byte-page-loading");
        sourcePathRef.current = null;
        finishTimerRef.current = null;
        if (failsafeTimerRef.current !== null) window.clearTimeout(failsafeTimerRef.current);
        failsafeTimerRef.current = null;
        setVisible(false);
      }
    }, remaining);
  }, [pathname]);

  return (
    <span
      ref={cursorRef}
      aria-hidden="true"
      className="byte-page-loading-cursor"
      data-visible={visible ? "true" : "false"}
      data-seasonal={seasonalTheme !== "none" ? seasonalTheme : undefined}
    >
      {seasonalTheme !== "none" ? (
        <SeasonalCursorGlyph theme={seasonalTheme} className="byte-seasonal-cursor-svg size-6" />
      ) : (
        PIXEL_COLORS.map((color, index) => (
          <span key={color} data-vertical={color} data-pixel-index={index} />
        ))
      )}
    </span>
  );
}
