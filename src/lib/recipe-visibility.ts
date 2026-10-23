import type { RecipeFamily, Variation } from "@/data/types";

/** Honest locked placeholder — the real text is replaced before serialization. */
export const LOCKED_STEP_TEXT = {
  fa: "این نکتهٔ حرفه‌ای برای اعضای بایت کلاب قفل شده است — با عضویت بازش کن.",
  en: "This pro tip is locked — BYTE CLUB members open it with a membership.",
} as const;

export function lockVariationForViewer(v: Variation, lockProNotes: boolean): Variation {
  const out: Variation = {
    ...v,
    steps: v.steps.map((block) => {
      if (!block.is_pro_tip) return block;
      // A locked step must not reveal its accompanying media, timing, stage,
      // or Brew pour amount through another part of the public projection.
      return {
        text_fa: LOCKED_STEP_TEXT.fa,
        text_en: LOCKED_STEP_TEXT.en,
        is_pro_tip: true,
        locked: true,
      };
    }),
  };
  if (lockProNotes) {
    delete out.pro_notes;
    out.pro_notes_locked = true;
  }
  return out;
}

/** Return a public-safe recipe family for guests when Club gating is active. */
export function projectRecipeForViewer(
  recipe: RecipeFamily,
  unlocked: boolean,
  variationHasProNotes: readonly boolean[] = [],
): RecipeFamily {
  if (unlocked) return recipe;
  return {
    ...recipe,
    variations: recipe.variations.map((variation, index) =>
      lockVariationForViewer(
        variation,
        Boolean(variation.pro_notes || variation.pro_notes_locked || variationHasProNotes[index]),
      ),
    ),
  };
}

/** Search crawlers always receive the guest-visible instruction set. */
export function lockRecipeFamilyForFree(recipe: RecipeFamily): RecipeFamily {
  return projectRecipeForViewer(recipe, false);
}
