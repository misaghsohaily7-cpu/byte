/**
 * edit-snapshot.ts — the family editor's dirty-diff payload (Rail F3,
 * extracted so the ~30-field snapshot contract is unit-testable and the
 * JSON.stringify only runs inside a useMemo keyed on the actual slices —
 * no re-stringify on unrelated renders).
 *
 * U — covers every editable field EXCEPT publish (shell-owned) and
 * transient UI state (saving / new-variation form / calculator).
 */
export interface FamilyEditorState {
  secondaryVerticalIds?: string[];
  authorId: string;
  titleFa: string;
  titleEn: string;
  descriptionFa: string;
  descriptionEn: string;
  storyFa: string;
  storyEn: string;
  image: string;
  difficulty: string;
  prepMin: string;
  cookMin: string;
  featured: boolean;
  showFormulaCalculator: boolean;
  isPro: boolean;
  accessLevel?: "public" | "club" | "pro";
  calorieAccess?: string;
  verticalId: string;
  category: string;
  selectedTags: ReadonlySet<string>;
  relatedToolIds?: string[];
  metaTitleFa: string;
  metaTitleEn: string;
  metaDescriptionFa: string;
  metaDescriptionEn: string;
  servings: string;
  nutrition: unknown[];
  equipment: unknown[];
  tips: unknown[];
  restMin: string;
  videoUrl: string;
  safetyFa: string;
  safetyEn: string;
  whyWorksFa: string;
  whyWorksEn: string;
  faq: unknown[];
  schedule: unknown[];
  care: unknown;
  troubleshoot: unknown[];
  tempGuide: unknown[];
  subs: unknown[];
  brew: unknown;
  serve: unknown;
}

export function buildEditSnapshot(s: FamilyEditorState): string {
  return JSON.stringify({
    authorId: s.authorId,
    titleFa: s.titleFa,
    titleEn: s.titleEn,
    descriptionFa: s.descriptionFa,
    descriptionEn: s.descriptionEn,
    storyFa: s.storyFa,
    storyEn: s.storyEn,
    image: s.image,
    difficulty: s.difficulty,
    prepMin: s.prepMin,
    cookMin: s.cookMin,
    featured: s.featured,
    showFormulaCalculator: s.showFormulaCalculator,
    isPro: s.isPro,
    accessLevel: s.accessLevel ?? (s.isPro ? "club" : "public"),
    calorieAccess: s.calorieAccess ?? "default",
    verticalId: s.verticalId,
    secondaryVerticalIds: s.secondaryVerticalIds ?? [],
    category: s.category,
    tags: [...s.selectedTags],
    relatedToolIds: s.relatedToolIds ?? [],
    metaTitleFa: s.metaTitleFa,
    metaTitleEn: s.metaTitleEn,
    metaDescriptionFa: s.metaDescriptionFa,
    metaDescriptionEn: s.metaDescriptionEn,
    servings: s.servings,
    nutrition: s.nutrition,
    equipment: s.equipment,
    tips: s.tips,
    restMin: s.restMin,
    videoUrl: s.videoUrl,
    safetyFa: s.safetyFa,
    safetyEn: s.safetyEn,
    whyWorksFa: s.whyWorksFa,
    whyWorksEn: s.whyWorksEn,
    faq: s.faq,
    schedule: s.schedule,
    care: s.care,
    troubleshoot: s.troubleshoot,
    tempGuide: s.tempGuide,
    subs: s.subs,
    brew: s.brew,
    serve: s.serve,
  });
}
