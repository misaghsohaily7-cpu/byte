"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

import { useContent } from "@/data/client";
import { verticalTokenFromQuery, worldParamFrom } from "@/lib/vertical-context";

/**
 * D5 — VERTICAL THEME SYNC (site-wide, fixed).
 *
 * Mirrors the ACTIVE world onto <html data-vertical="<token>">. The query
 * param is a vertical ID; it MUST be mapped to its COLOR TOKEN (bakery→mustard,
 * pastry→brand, coffee→crust, drinks→leaf, …) or no `[data-vertical]` block
 * matches — the exact bug that made the owner's world switch appear dead.
 *
 * Per-item scopes (cards/creator pages) still win by CSS proximity, so an
 * item's own vertical color is never overridden by the page default.
 */
export function VerticalThemeSync() {
  const { getVertical } = useContent();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    const html = document.documentElement;
    const param = worldParamFrom(searchParams);
    const token = verticalTokenFromQuery(param, (id) => getVertical(id)?.color);
    html.setAttribute("data-vertical", token);
  }, [pathname, searchParams, getVertical]);

  return null;
}
