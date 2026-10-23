/**
 * vertical-context.ts (D5) — PURE vertical-context resolution.
 *
 * The query param carries a VERTICAL ID (bakery/pastry/coffee/drinks/cooking/
 * health); the `[data-vertical="<token>"]` CSS blocks are keyed by COLOR TOKEN
 * (mustard/brand/crust/leaf/blue/olive/cooking/health). The old sync set the raw id,
 * so nothing matched — this is the bug behind the owner's complaint.
 */
import { isVerticalThemeToken } from "@/lib/vertical-colors";

export const DEFAULT_VERTICAL_TOKEN = "mustard";

/** The site-wide default token when no world is selected. */
export function verticalTokenFromQuery(
  param: string | null | undefined,
  lookup: (id: string) => string | undefined,
): string {
  if (!param || param === "all") return DEFAULT_VERTICAL_TOKEN;
  const viaId = lookup(param);
  if (viaId) return viaId;
  // tolerate a param that is ALREADY a theme token
  return isVerticalThemeToken(param) ? param : DEFAULT_VERTICAL_TOKEN;
}

/** Read the world from either `?vertical=` or the `?world=` alias. */
export function worldParamFrom(params: {
  get(name: string): string | null;
}): string | null {
  return params.get("vertical") ?? params.get("world");
}
