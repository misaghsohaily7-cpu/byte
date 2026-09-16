/**
 * health-scope.ts — R2b-HF: THE health scope rule, pure and single-sourced.
 *
 * Two axes, never conflated:
 *   1. SPECIALIZED — vertical=health holds ONLY content ABOUT health:
 *      clinical guides, allergen protocols, meal-plan medicine.
 *   2. CROSS-CUTTING — dietary needs (vegetarian, gluten-free, renal-safe,
 *      low-FODMAP …) are the `dietary` TAG GROUP riding on content in its
 *      TRUE vertical: gluten-free pizza stays in BAKERY + dietary:gluten-free.
 *
 * A dietary tag NEVER moves a recipe. There is no code path here that can —
 * attach/detach take and return `verticalId` untouched.
 */

export const HEALTH_VERTICAL_ID = "health";
export const DIETARY_TAG_GROUP = "dietary";

/** Canonical clinical wording (R2b-HF) — the seed literal is pinned to
 *  these exact strings by health-scope.test.ts (file-text drift guard). */
export const HEALTH_SCOPE_WORDING = {
  taglineFa: "تغذیه بالینی و رژیم‌درمانی",
  taglineEn: "Clinical nutrition & therapeutic dietetics",
} as const;

/** Anything smelling like GENERAL food content — must not live under health. */
const GENERAL_FOOD_SIGNALS: RegExp[] = [
  /\bcooking\b/i,
  /\brecipe\b/i,
  /\bdelicious\b/i,
  /\beveryday\b/i,
  /پخت/,
  /آشپز/,
  /خوشمزه/,
  /روزمره/,
];

/** Markers that DO justify vertical=health (title or tags). */
const CLINICAL_MARKERS: RegExp[] = [
  /clinical/i,
  /therapeutic/i,
  /dietetic/i,
  /allergen/i,
  /low[-\s]?fodmap/i,
  /renal/i,
  /meal[-\s]?plan/i,
  /protocol/i,
  /management/i,
  /بالینی/,
  /رژیم‌?درمانی/,
  /کلیوی/,
  /آلرژن/,
  /پروتکل/,
];

const testAny = (value: string, rx: RegExp[]) => rx.some((r) => r.test(value));

export type HealthCandidate = {
  verticalId?: string | null;
  titleFa?: string | null;
  titleEn?: string | null;
  tagSlugs?: string[] | null;
};

/** Does this item carry clinical signals (title or tags)? */
export function hasClinicalSignal(item: HealthCandidate): boolean {
  const haystack = [item.titleFa ?? "", item.titleEn ?? "", ...(item.tagSlugs ?? [])];
  return haystack.some((h) => testAny(h, CLINICAL_MARKERS));
}

/**
 * The scope predicate: EVERY row filed under health must carry a clinical
 * signal; offenders are returned untouched for reporting. Empty health
 * shelf ⇒ trivially ok (that is today's truth — the rule keeps it honest).
 */
export function holdsOnlyClinicalHealthContent<T extends HealthCandidate>(
  items: T[],
): { ok: boolean; offenders: T[] } {
  const offenders = items.filter(
    (i) => i.verticalId === HEALTH_VERTICAL_ID && !hasClinicalSignal(i),
  );
  return { ok: offenders.length === 0, offenders };
}

/**
 * Subtitle sanitizer — what the health hero MAY say. Rejects general
 * nutrition/cooking wording (the pre-R2b-HF wording failed exactly this)
 * and falls back to the canonical clinical pair. Idempotent.
 */
export function sanitizeHealthWording(w: {
  taglineFa?: string | null;
  taglineEn?: string | null;
  subtitleFa?: string | null;
  subtitleEn?: string | null;
}): { fa: string; en: string } {
  const fa = w.subtitleFa?.trim() || w.taglineFa?.trim() || "";
  const en = w.subtitleEn?.trim() || w.taglineEn?.trim() || "";
  const tainted = testAny(fa, GENERAL_FOOD_SIGNALS) || testAny(en, GENERAL_FOOD_SIGNALS);
  return tainted || !fa || !en
    ? { fa: HEALTH_SCOPE_WORDING.taglineFa, en: HEALTH_SCOPE_WORDING.taglineEn }
    : { fa, en };
}

/* ── the dietary facet axis: tag ops that CANNOT touch the vertical ── */

export type TaggedItem = { verticalId: string; tagSlugs: string[] };

/** Attach a dietary tag — ONLY known slugs from the dietary group land
 *  (G10: unknown refs are pruned, never minted); verticalId is preserved
 *  by identity, that is the whole point of this function. */
export function attachDietaryTag(
  item: TaggedItem,
  slug: string,
  knownDietarySlugs: ReadonlySet<string>,
): TaggedItem {
  if (!knownDietarySlugs.has(slug)) return item;
  if (item.tagSlugs.includes(slug)) return { ...item };
  return { verticalId: item.verticalId, tagSlugs: [...item.tagSlugs, slug] };
}

export function detachDietaryTag(item: TaggedItem, slug: string): TaggedItem {
  return { verticalId: item.verticalId, tagSlugs: item.tagSlugs.filter((s) => s !== slug) };
}
