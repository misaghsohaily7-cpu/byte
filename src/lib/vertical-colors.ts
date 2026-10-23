import type { ColorToken } from "@/data/types";

/**
 * Vertical theming (Rail F4) — one hex table drives BOTH surfaces:
 *  - CSS-variable tokens per `[data-vertical="<token>"]` scope in
 *    globals.css (site-wide adapt: page root + focus rings), AND
 *  - static per-item chip classes that consume `/var(--vertical-*)` so a
 *    chip colored by ITS vertical renders correctly anywhere (a card in a
 *    neutral grid keeps its world color) while inheriting the dark-mode
 *    contrast overrides from the scope rules.
 * Every token carries the SAME var-driven classes — adding a hex here and
 * a globals.css block is the whole "new vertical" story; unknown tokens
 * fall back to mustard.
 *
 * Legacy note: the map still returns { bg, text, chip } — its 15 call
 * sites are untouched; the VALUES now consume the vars instead of
 * carrying per-item hexes (the owner's Phase 1.2 cooking/health hexes
 * moved INTO the globals.css token blocks).
 */
export interface VerticalColorTheme {
  /** the element attribute that scopes the four var tokens */
  data: Record<string, string>;
  bg: string;
  text: string;
  chip: string;
}

/**
 * The attribute pair for consumers that scope the vars themselves
 * (POC cards + filter chips): { "data-vertical": token }.
 */
export function dataVertical(token: string): Record<string, string> {
  return { "data-vertical": token || "mustard" };
}

/** the token list vertical-colors + globals.css agree on. */
export const VERTICAL_THEME_TOKENS = [
  "mustard", "brand", "crust", "leaf", "blue", "olive", "cooking", "health",
] as const;

export function isVerticalThemeToken(token: string): token is ColorToken {
  return (VERTICAL_THEME_TOKENS as readonly string[]).includes(token);
}

/** Canonical palette for a vertical; the id override also repairs old DB rows. */
export function canonicalVerticalColor(verticalId: string, storedColor?: string | null): ColorToken {
  if (verticalId === "drinks") return "blue";
  return storedColor && isVerticalThemeToken(storedColor) ? storedColor : "mustard";
}

const VAR_CHIP =
  "bg-[var(--vertical-primary)] text-[var(--vertical-text)]";

const VERTICAL_COLORS: Record<string, VerticalColorTheme> = {
  mustard: { data: dataVertical("mustard"), bg: VAR_CHIP, text: "text-[var(--vertical-text)]", chip: VAR_CHIP },
  brand: { data: dataVertical("brand"), bg: VAR_CHIP, text: "text-[var(--vertical-text)]", chip: VAR_CHIP },
  crust: { data: dataVertical("crust"), bg: VAR_CHIP, text: "text-[var(--vertical-text)]", chip: VAR_CHIP },
  leaf: { data: dataVertical("leaf"), bg: VAR_CHIP, text: "text-[var(--vertical-text)]", chip: VAR_CHIP },
  blue: { data: dataVertical("blue"), bg: VAR_CHIP, text: "text-[var(--vertical-text)]", chip: VAR_CHIP },
  olive: { data: dataVertical("olive"), bg: VAR_CHIP, text: "text-[var(--vertical-text)]", chip: VAR_CHIP },
  cooking: { data: dataVertical("cooking"), bg: VAR_CHIP, text: "text-[var(--vertical-text)]", chip: VAR_CHIP },
  health: { data: dataVertical("health"), bg: VAR_CHIP, text: "text-[var(--vertical-text)]", chip: VAR_CHIP },
};

/** legacy consumers (unknown-token fallback → mustard, unchanged) */
export function getVerticalColor(token: string): VerticalColorTheme {
  return (
    VERTICAL_COLORS[token] ??
    VERTICAL_COLORS.mustard
  );
}

/** Rail F4 — a var-utility for components that want ONE token directly
 *  (e.g. focus rings, accent borders): text-[var(--vertical-accent)] … */
export function verticalVar(
  token: string,
  kind: "primary" | "accent" | "muted" | "text" = "primary",
): string {
  void token;
  return `var(--vertical-${kind})`;
}
