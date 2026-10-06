/**
 * creator-format.ts (I3) — PURE display formatting for the public creator
 * page. Kept dependency-free so the numbers/truncation are unit-tested.
 */

/**
 * Instagram-style follower formatting, locale-stable (always Latin digits):
 *   999 → "999" · 12_345 → "12.3K" · 1_200_000 → "1.2M".
 * Unknown/negative → null (the caller omits the count rather than showing 0).
 */
export function formatFollowers(n: number | null | undefined): string | null {
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return null;
  if (n < 1_000) return String(Math.round(n));
  if (n < 1_000_000) {
    const k = n / 1_000;
    return `${trim1(k)}K`;
  }
  const m = n / 1_000_000;
  return `${trim1(m)}M`;
}

/** one decimal, but drop a trailing ".0" (12.0K → 12K) */
function trim1(v: number): string {
  const r = Math.round(v * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

/** Meta-description truncation (≤160 chars) without cutting mid-word. */
export function truncateMeta(text: string | null | undefined, max = 160): string {
  const t = (text ?? "").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}
