/**
 * creator-wizard.ts (I5) — PURE state + validation for the simplified
 * influencer recipe wizard. No React, no DB: the wizard UI and vitest share
 * these rules, so navigation/validation/persistence can't drift.
 *
 * JARGON-FREE by design: "ingredients" and "steps", never formula/hydration.
 */

export const WIZARD_STORAGE_KEY = "byte:creator-wizard:v1";
export const WIZARD_UNITS = ["g", "ml", "piece", "tbsp", "tsp"] as const;
export type WizardUnit = (typeof WIZARD_UNITS)[number];

export type WizardIngredient = { ingredientId: string; amount: number; unit: string };
export type WizardStep = { textFa: string; textEn: string; image: string | null };

export type WizardState = {
  currentStep: 1 | 2 | 3 | 4;
  basics: {
    servings?: number;
    secondaryVerticalIds?: string[];
    photo: string | null;
    titleEn: string;
    titleFa: string;
    vertical: string;
    description: string;
  };
  ingredients: WizardIngredient[];
  steps: WizardStep[];
};

export const EMPTY_WIZARD: WizardState = {
  currentStep: 1,
  basics: { photo: null, titleEn: "", titleFa: "", vertical: "", description: "", servings: 4, secondaryVerticalIds: [] },
  ingredients: [],
  steps: [{ textFa: "", textEn: "", image: null }, { textFa: "", textEn: "", image: null }],
};

export const MIN_INGREDIENTS = 2;
export const MIN_STEPS = 2;

/** slug from the EN title (matches the repository's slugifyEn) */
export function slugFromTitle(titleEn: string): string {
  return titleEn
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
}

/** Is the given step's data complete? (step 4 is a review, always "complete") */
export function stepComplete(state: WizardState, step: 1 | 2 | 3 | 4): boolean {
  if (step === 1) {
    const b = state.basics;
    return !!b.photo && b.titleEn.trim().length > 0 && b.titleFa.trim().length > 0 && !!b.vertical && Number.isInteger(b.servings ?? 4) && (b.servings ?? 4) > 0 && (b.servings ?? 4) <= 9999;
  }
  if (step === 2) {
    return (
      state.ingredients.length >= MIN_INGREDIENTS &&
      state.ingredients.every((i) => !!i.ingredientId && i.amount > 0 && !!i.unit)
    );
  }
  if (step === 3) {
    return (
      state.steps.length >= MIN_STEPS &&
      state.steps.every((s) => s.textFa.trim().length > 0)
    );
  }
  return true;
}

/** May the wizard advance from the CURRENT step? */
export function canAdvance(state: WizardState): boolean {
  return stepComplete(state, state.currentStep);
}

/** Clamp a target step to 1..4 (used by next/back). */
export function clampStep(step: number): 1 | 2 | 3 | 4 {
  return Math.min(4, Math.max(1, Math.round(step))) as 1 | 2 | 3 | 4;
}

/* ── immutable list edits ─────────────────────────────────────────────── */

export function addIngredient(state: WizardState, ing: WizardIngredient): WizardState {
  return { ...state, ingredients: [...state.ingredients, ing] };
}

export function removeIngredient(state: WizardState, index: number): WizardState {
  return { ...state, ingredients: state.ingredients.filter((_, i) => i !== index) };
}

export function updateIngredient(state: WizardState, index: number, patch: Partial<WizardIngredient>): WizardState {
  return {
    ...state,
    ingredients: state.ingredients.map((ing, i) => (i === index ? { ...ing, ...patch } : ing)),
  };
}

export function addStep(state: WizardState): WizardState {
  return { ...state, steps: [...state.steps, { textFa: "", textEn: "", image: null }] };
}

export function removeStep(state: WizardState, index: number): WizardState {
  return { ...state, steps: state.steps.filter((_, i) => i !== index) };
}

export function updateStep(state: WizardState, index: number, patch: Partial<WizardStep>): WizardState {
  return { ...state, steps: state.steps.map((s, i) => (i === index ? { ...s, ...patch } : s)) };
}

/** Move a step one position up (-1) or down (+1); out-of-range is a no-op. */
export function moveStep(state: WizardState, index: number, dir: -1 | 1): WizardState {
  const j = index + dir;
  if (j < 0 || j >= state.steps.length) return state;
  const steps = [...state.steps];
  [steps[index], steps[j]] = [steps[j], steps[index]];
  return { ...state, steps };
}

/* ── persistence (defensive) ──────────────────────────────────────────── */

export function serializeWizard(state: WizardState): string {
  return JSON.stringify(state);
}

/** Parse a persisted blob, falling back to EMPTY_WIZARD on any malformation. */
export function parseWizard(raw: string | null): WizardState {
  if (!raw) return EMPTY_WIZARD;
  try {
    const v = JSON.parse(raw) as Partial<WizardState>;
    if (!v || typeof v !== "object") return EMPTY_WIZARD;
    return {
      currentStep: clampStep(typeof v.currentStep === "number" ? v.currentStep : 1),
      basics: {
        servings: typeof v.basics?.servings === "number" ? v.basics.servings : 4,
        secondaryVerticalIds: Array.isArray(v.basics?.secondaryVerticalIds) ? v.basics.secondaryVerticalIds.filter((id): id is string => typeof id === "string") : [],
        photo: typeof v.basics?.photo === "string" ? v.basics.photo : null,
        titleEn: typeof v.basics?.titleEn === "string" ? v.basics.titleEn : "",
        titleFa: typeof v.basics?.titleFa === "string" ? v.basics.titleFa : "",
        vertical: typeof v.basics?.vertical === "string" ? v.basics.vertical : "",
        description: typeof v.basics?.description === "string" ? v.basics.description : "",
      },
      ingredients: Array.isArray(v.ingredients)
        ? v.ingredients
            .filter((i) => i && typeof i.ingredientId === "string")
            .map((i) => ({ ingredientId: i.ingredientId, amount: Number(i.amount) || 0, unit: String(i.unit ?? "g") }))
        : [],
      steps: Array.isArray(v.steps)
        ? v.steps
            .filter((s) => s && typeof s === "object")
            .map((s) => ({
              textFa: typeof s.textFa === "string" ? s.textFa : "",
              textEn: typeof s.textEn === "string" ? s.textEn : "",
              image: typeof s.image === "string" ? s.image : null,
            }))
        : EMPTY_WIZARD.steps,
    };
  } catch {
    return EMPTY_WIZARD;
  }
}

/* ── submit payload ───────────────────────────────────────────────────── */

export type WizardSubmitPayload = {
  servings: number;
  secondaryVerticalIds: string[];
  titleFa: string;
  titleEn: string;
  verticalId: string;
  slug: string;
  descriptionFa: string;
  descriptionEn: string;
  image: string;
  ingredients: WizardIngredient[];
  steps: { text_fa: string; text_en: string; image?: string }[];
};

export function toSubmitPayload(state: WizardState): WizardSubmitPayload {
  return {
    servings: state.basics.servings ?? 4,
    secondaryVerticalIds: [...new Set(state.basics.secondaryVerticalIds ?? [])].filter((id) => id !== state.basics.vertical),
    titleFa: state.basics.titleFa.trim(),
    titleEn: state.basics.titleEn.trim(),
    verticalId: state.basics.vertical,
    slug: slugFromTitle(state.basics.titleEn),
    descriptionFa: state.basics.description.trim(),
    descriptionEn: state.basics.description.trim(),
    image: state.basics.photo ?? "",
    ingredients: state.ingredients.map((i) => ({ ...i })),
    steps: state.steps.map((s) => ({
      text_fa: s.textFa.trim(),
      text_en: s.textEn.trim(),
      ...(s.image ? { image: s.image } : {}),
    })),
  };
}
