/**
 * admin/ingredient-search.ts — the ingredient picker's search + ranking (UI1).
 *
 * PURE (G4): no DB, no React, no request context. The shared picker component
 * and these tests import one implementation — the ranking never lives in a
 * component (G2: one behavior source for the picker question).
 *
 * MATCH RANKING (priority order):
 *   0 exact       — slug, nameFa or nameEn EQUALS the query (case-insensitive)
 *   1 prefix      — nameFa or nameEn starts with the query
 *   2 substring   — nameFa or nameEn contains the query
 *   3 fuzzy       — approximate SUBSTRING match on the romanized nameEn or
 *                  nameFa: within min(3, half the query length) edits of any
 *                  window (the Persian↔Latin bridge — "گوجه" romanizes to
 *                  "gogje", so a Latin typoscript still finds it). See
 *                  fuzzySubstringWithin for why both choices are load-bearing.
 * Within every rank: vertical relevance first (R2a — in-world beats shared
 * beats out-of-world), then nameFa alphabetically.
 *
 * TWO SEARCH MODES (this is the load-bearing audit finding):
 *   query === "" → the STRICT R2a default view — vertical members + the
 *                  "shared" sentinel only, relevance-sorted, UNCAPPED. This
 *                  is the pre-UI1 behavior exactly (bakery shows its 79).
 *   query ≠ ""  → EVERY ingredient is a candidate. This is required by the
 *                  live pins: گوجه‌فرنگی is cooking+health only, so finding
 *                  it from the BAKERY builder is impossible under strict
 *                  scoping. Vertical membership survives as the rank
 *                  tiebreak, so in-world matches still surface first — the
 *                  honest middle ground between "find anything" and "nothing
 *                  irrelevant shows by default".
 *
 * RESULTS: capped at MAX_RESULTS for a typed query (perf + dropdown sanity);
 * the empty query keeps the full scoped list (existing behavior).
 *
 * HIGHLIGHTS: highlightedNameFa/En are HTML strings wrapping the matched
 * range in <mark>. Every text segment is HTML-ESCAPED — the query is user
 * input and would otherwise inject markup through the highlight.
 */

import {
  SHARED,
  filterIngredientsForVertical,
  sortByRelevance,
  verticalRelevance,
  type VerticalAware,
} from "./ingredient-filter";

export const MAX_RESULTS = 20;
export const FUZZY_MAX_DISTANCE = 3;

export type MatchType = "exact" | "prefix" | "substring" | "fuzzy" | "none";

export interface SearchResult<T> {
  ingredient: T;
  matchType: MatchType;
  highlightedNameFa: string;
  highlightedNameEn: string;
}

/** what a searchable ingredient must expose (PickerIngredient satisfies it;
 *  the builder maps verticalIds → verticals before calling). */
export interface Searchable extends VerticalAware {
  id?: string;
}

export interface SearchOptions {
  /** ALL WORLDS toggle (R2a): the empty query lists every world, not just
   *  this one. A typed query always searches everywhere regardless. */
  showAllWorlds?: boolean;
  /** ingredient ids to hide (rows already used in the formula). Applied
   *  BEFORE the cap so the dropdown still fills to MAX_RESULTS. */
  excludeIds?: readonly string[];
}

/* ── text normalization (with an index map back to the original) ──────── */

interface Mapped {
  out: string; // normalized text
  map: number[]; // map[k] = index in the ORIGINAL of out[k]
}

/** unify Arabic/Persian letter variants so a keyboard choice never hides a
 *  match (ي/ى→ی, ك→ک, ة→ه, …) */
const PERSIAN_UNIFY: Record<string, string> = {
  ي: "ی", ى: "ی", ك: "ک", ؤ: "و", ئ: "ی", إ: "ا", أ: "ا",
};
/** zero-width joiner/non-joiner, BOM-ish marks, tatweel and the ALM —
 *  stripped so "گوجه‌فرنگی" (ZWNJ) and "گوجه فرنگی" (space) match alike */
const STRIP_RE = /[\u200B-\u200F\u202A-\u202E\u061C\u0640\uFEFF]/;
const WS_RE = /\s/;

/**
 * Normalize for MATCHING (trim + lowercase + unify + strip zero-width).
 * Keeps a map so a match found in the normalized text can be highlighted on
 * the ORIGINAL characters.
 */
function normWithMap(input: string | undefined | null): Mapped {
  const lower = (input ?? "").toLowerCase();
  const out: string[] = [];
  const map: number[] = [];
  for (let i = 0; i < lower.length; i++) {
    const ch = lower[i];
    if (STRIP_RE.test(ch)) continue;
    out.push(PERSIAN_UNIFY[ch] ?? ch);
    map.push(i);
  }
  // trim whitespace at the edges (kept above, dropped here)
  let a = 0;
  let b = out.length;
  while (a < b && WS_RE.test(out[a])) a++;
  while (b > a && WS_RE.test(out[b - 1])) b--;
  return { out: out.slice(a, b).join(""), map: map.slice(a, b) };
}

/** Persian → Latin romanization table (the fuzzy bridge). Multi-char output
 *  ("چ"→"ch") keeps ONE source index per output char. */
const ROMAN: Record<string, string> = {
  ا: "a", أ: "a", إ: "a", آ: "a", ب: "b", پ: "p", ت: "t", ث: "s",
  ج: "j", چ: "ch", ح: "h", خ: "kh", د: "d", ذ: "z", ر: "r", ز: "z",
  ژ: "zh", س: "s", ش: "sh", ص: "s", ض: "z", ط: "t", ظ: "z", ع: "a",
  غ: "gh", ف: "f", ق: "gh", ک: "k", گ: "g", ل: "l", م: "m", ن: "n",
  و: "o", ه: "e", ی: "i", ئ: "y", ء: "",
};

/** Romanize a NORMALIZED string; the map indexes the input it was given. */
function romanizeWithMap(m: Mapped): Mapped {
  let out = "";
  const map: number[] = [];
  for (let k = 0; k < m.out.length; k++) {
    const ch = m.out[k];
    const r = ROMAN[ch];
    if (r === undefined) {
      // Latin letters, digits, spaces and punctuation pass through untouched
      out += ch;
      map.push(k);
    } else {
      for (const c of r) {
        out += c;
        map.push(k);
      }
    }
  }
  return { out, map };
}

/* ── edit distance (bounded: we only ever need "is it within 3?") ──────── */

/**
 * Approximate SUBSTRING match: is `query` within `max` edits of any window
 * of `text`? Two deliberate choices over plain whole-name Levenshtein:
 *
 *   1. SUBSTRING — the DP's first row is all zeros, so the match may start
 *      anywhere. Whole-name distance can never reach the typoscript case:
 *      "gogje" sits 0 edits from the "گوجه" window of "گوجه‌فرنگی" but 7
 *      from the whole romanized name.
 *   2. SCALED BUDGET — never more than half the query length. A fixed ≤ 3
 *      would match any 3-char query against any 3-char window ("xyz" would
 *      hit everything); the scale keeps short queries honest and is still
 *      generous for real typos (len 5 → 2, len 6+ → 3).
 */
function fuzzySubstringWithin(text: string, query: string, max: number): boolean {
  const m = query.length;
  if (m === 0 || text.length === 0) return false;
  const budget = Math.min(max, Math.floor(m / 2));
  if (budget <= 0) return false;
  // rows over the TEXT; row i accounts for the query prefix [0..i).
  // prev[j] = 0 everywhere = "a match may begin at any position".
  let prev = new Array<number>(text.length + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    const cur = new Array<number>(text.length + 1);
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= text.length; j++) {
      const cost = query[i - 1] === text[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > budget) return false; // this query prefix is nowhere close
    prev = cur;
  }
  return prev.some((v) => v <= budget);
}

/* ── highlight (HTML string, escaped) ───────────────────────────────────── */

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;",
  );
}

/**
 * Wrap the normalized range [start, end) of `original` in <mark>, mapping
 * indices back through `mapped`. Text outside the range is escaped too —
 * the whole field is an HTML string.
 */
function highlightRange(original: string, mapped: Mapped, start: number, end: number): string {
  if (end <= start || mapped.map.length === 0) return esc(original);
  const oStart = mapped.map[start];
  const oEnd = mapped.map[end - 1] + 1;
  return (
    esc(original.slice(0, oStart)) +
    "<mark>" +
    esc(original.slice(oStart, oEnd)) +
    "</mark>" +
    esc(original.slice(oEnd))
  );
}

interface BestMatch {
  type: Exclude<MatchType, "none">;
  which: "fa" | "en";
  start: number; // index into the NORMALIZED name
  end: number;
}

/**
 * The single per-ingredient decision (first rank wins):
 * exact → prefix → substring → fuzzy. Fuzzy compares the ROMANIZED query
 * against the romanized nameEn and nameFa; its highlight covers the whole
 * matched name (an approximate match has no honest exact range).
 */
function bestMatch(ing: Searchable, q: string, rq: string): BestMatch | null {
  const fa = normWithMap(ing.nameFa);
  const en = normWithMap(ing.nameEn);

  if (ing.id) {
    const slug = normWithMap(ing.id);
    if (slug.out === q) return { type: "exact", which: "en", start: 0, end: en.map.length };
  }
  if (fa.out === q) return { type: "exact", which: "fa", start: 0, end: fa.map.length };
  if (en.out === q) return { type: "exact", which: "en", start: 0, end: en.map.length };

  if (fa.out.startsWith(q)) return { type: "prefix", which: "fa", start: 0, end: q.length };
  if (en.out.startsWith(q)) return { type: "prefix", which: "en", start: 0, end: q.length };

  const iFa = fa.out.indexOf(q);
  if (iFa >= 0) return { type: "substring", which: "fa", start: iFa, end: iFa + q.length };
  const iEn = en.out.indexOf(q);
  if (iEn >= 0) return { type: "substring", which: "en", start: iEn, end: iEn + q.length };

  // fuzzy on the romanized names — skip an EMPTY name, or "" would sit within
  // budget of any short query and match everything
  if (en.out) {
    if (fuzzySubstringWithin(romanizeWithMap(en).out, rq, FUZZY_MAX_DISTANCE))
      return { type: "fuzzy", which: "en", start: 0, end: en.map.length };
  }
  if (fa.out) {
    if (fuzzySubstringWithin(romanizeWithMap(fa).out, rq, FUZZY_MAX_DISTANCE))
      return { type: "fuzzy", which: "fa", start: 0, end: fa.map.length };
  }

  return null;
}

function rankOf(t: MatchType): number {
  return t === "exact" ? 0 : t === "prefix" ? 1 : t === "substring" ? 2 : t === "fuzzy" ? 3 : 4;
}

/* ── the public search ───────────────────────────────────────────────────── */

export function searchIngredients<T extends Searchable>(
  query: string,
  ingredients: readonly T[],
  vertical: string,
  opts: SearchOptions = {},
): SearchResult<T>[] {
  const q = normWithMap(query).out;
  const exclude = opts.excludeIds ? new Set(opts.excludeIds) : null;
  const pool = exclude ? ingredients.filter((i) => !exclude.has(i.id ?? "")) : ingredients;

  // empty query — the strict R2a default view, UNCAPPED (existing behavior)
  if (!q) {
    const scoped = opts.showAllWorlds
      ? pool
      : filterIngredientsForVertical(pool, vertical);
    return sortByRelevance(scoped, vertical).map((i) => ({
      ingredient: i,
      matchType: "none" as const,
      highlightedNameFa: esc(i.nameFa ?? ""),
      highlightedNameEn: esc(i.nameEn ?? ""),
    }));
  }

  // typed query — every ingredient is a candidate; rank, then cap
  const rq = romanizeWithMap(normWithMap(q)).out;
  const scored: { ing: T; mt: Exclude<MatchType, "none"> }[] = [];
  for (const ing of pool) {
    const m = bestMatch(ing, q, rq);
    if (m) scored.push({ ing, mt: m.type });
  }
  scored.sort((a, b) => {
    const fa = normWithMap(a.ing.nameFa).out;
    const fb = normWithMap(b.ing.nameFa).out;
    return (
      rankOf(a.mt) - rankOf(b.mt) ||
      verticalRelevance(a.ing, vertical) - verticalRelevance(b.ing, vertical) ||
      fa.localeCompare(fb)
    );
  });

  return scored.slice(0, MAX_RESULTS).map(({ ing, mt }) => {
    const fa = normWithMap(ing.nameFa);
    const en = normWithMap(ing.nameEn);
    const m = bestMatch(ing, q, rq)!; // recomputed for the highlight range
    const mapped = m.which === "fa" ? fa : en;
    const original = m.which === "fa" ? (ing.nameFa ?? "") : (ing.nameEn ?? "");
    const hl = highlightRange(original, mapped, m.start, m.end);
    return {
      ingredient: ing,
      matchType: mt,
      highlightedNameFa: m.which === "fa" ? hl : esc(ing.nameFa ?? ""),
      highlightedNameEn: m.which === "en" ? hl : esc(ing.nameEn ?? ""),
    };
  });
}

export { SHARED };
