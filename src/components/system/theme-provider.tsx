"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";

/**
 * ThemeProvider — R6 STEP A (theme infrastructure).
 *
 * Contract (owner spec):
 *  - persists to localStorage under "byte-theme" (a NEW key — existing
 *    localStorage keys are never touched)
 *  - the data-theme attribute on <html> is set by the inline boot script
 *    in the root layout BEFORE first paint (no flash); this provider only
 *    MIRRORS that attribute into React — it is the single source of truth
 *  - all visuals are CSS-driven off [data-theme] (globals.css), so the
 *    correct skin is painted even before hydration
 *  - first visit respects system preference (the boot script's job)
 *  - the admin panel opts out via its own force-light [data-theme="light"]
 *    scope (owner rule: admin is always its own utilitarian style)
 *
 * Implementation note: the theme lives in the DOM, not in React state.
 * useSyncExternalStore subscribes to the attribute via MutationObserver
 * (plus the `storage` event for cross-tab sync) — no effects, no
 * setState-in-effect, no hydration mismatches.
 */

export type Theme = "light" | "dark";

interface ThemeContextValue {
  theme: Theme;
  toggle: () => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const STORAGE_KEY = "byte-theme";

function getSnapshot(): Theme {
  return document.documentElement.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";
}

function getServerSnapshot(): Theme {
  // Pre-hydration mirror of the boot script's default (light is the
  // byte-identical baseline). Hydration re-syncs from the real attribute.
  return "light";
}

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    observer.disconnect();
    window.removeEventListener("storage", onStorage);
  };
}

function applyTheme(theme: Theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const color = theme === "dark" ? "#1A1612" : "#F6F0E1";
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    meta.setAttribute("content", color);
  });
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* private mode / storage disabled — theme still applies for the tab */
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setTheme = useCallback((next: Theme) => {
    applyTheme(next);
  }, []);

  const toggle = useCallback(() => {
    applyTheme(
      document.documentElement.getAttribute("data-theme") === "dark"
        ? "light"
        : "dark",
    );
  }, []);

  const value = useMemo(
    () => ({ theme, toggle, setTheme }),
    [theme, toggle, setTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }
  return ctx;
}
