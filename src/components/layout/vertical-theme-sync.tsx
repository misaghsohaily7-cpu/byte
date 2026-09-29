"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Rail F4 — VERTICAL THEME SYNC (site-wide).
 *
 * The four --vertical-* tokens are declared per `[data-vertical="<token>"]`
 * scope in globals.css. This tiny island mirrors the ACTIVE world ("active"
 * = the ?vertical= param on a listing page) onto <html>, so the whole
 * surface adapts instantly: focus rings, per-item badge scopes that don't
 * carry their own palette, selection accents.
 *
 * Priority: an explicit html attribute set here does not fight per-item
 * scopes — CSS attribute resolution takes the CLOSEST [data-vertical]
 * node, so item chips colored by their own vertical always win over the
 * page-wide default (G-rule: hierarchy by proximity, not by JS).
 */
export function VerticalThemeSync() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    const html = document.documentElement;
    const param = searchParams.get("vertical");
    const next = param && param !== "all" ? param : "";
    if (next) {
      html.setAttribute("data-vertical", next);
    } else {
      html.removeAttribute("data-vertical");
    }
  }, [pathname, searchParams]);

  return null;
}
