import type { Article, ContentAccessLevel, RecipeFamily, Variation } from "@/data/types";

export const LOCKED_STEP_TEXT = {
  fa: "این بخش برای اعضای BYTE LAB در دسترس است.",
  en: "This section is available to BYTE LAB members.",
} as const;

const rank: Record<ContentAccessLevel, number> = { public: 0, club: 1, pro: 2 };

export function canAccess(required: ContentAccessLevel | undefined, actual: ContentAccessLevel): boolean {
  return rank[required ?? "public"] <= rank[actual];
}

function lockStep(required: ContentAccessLevel): Variation["steps"][number] {
  return {
    text_fa: required === "pro" ? "این بخش برای اعضای BYTE STUDIO در دسترس است." : LOCKED_STEP_TEXT.fa,
    text_en: required === "pro" ? "This section is available to BYTE STUDIO members." : LOCKED_STEP_TEXT.en,
    locked: true,
    ...(required === "club" ? { is_pro_tip: true } : {}),
    access_level: required,
  };
}

/** Hides all formula and method data while retaining safe variation metadata. */
export function lockVariationForAccess(variation: Variation, accessLevel: ContentAccessLevel): Variation {
  const proTipCount = variation.steps.filter(
    (s) => s.is_pro_tip || (s.access_level && s.access_level !== "public"),
  ).length;
  const out: Variation = {
    ...variation,
    access_level: accessLevel,
    content_locked: true,
    locked_summary: {
      step_count: variation.steps.length,
      pro_tip_count: proTipCount,
      has_pro_notes: Boolean(variation.pro_notes || variation.pro_notes_locked),
    },
    formula: { target: { pieces: 0, weight_per_piece_g: 0 }, items: [] },
    fermentation: { time_h: 0, temp_c: 0, type: "" },
    steps: [],
    source: "",
    related_article_ids: [],
    related_product_ids: [],
    related_tool_ids: [],
  };
  delete out.pro_notes;
  delete out.baking_profile;
  delete out.pro_notes_locked;
  delete out.video_url;
  delete out.ratio_label;
  return out;
}

/** Compatibility projection for the original Club notes/tips gate. */
export function lockVariationForViewer(v: Variation, lockProNotes: boolean): Variation {
  const out: Variation = {
    ...v,
    steps: v.steps.map((block) => {
      const required = block.access_level ?? (block.is_pro_tip ? "club" : "public");
      return required === "public" ? block : lockStep(required);
    }),
  };
  if (lockProNotes) {
    delete out.pro_notes;
    out.pro_notes_locked = true;
  }
  return out;
}

/** Projects a recipe to the viewer's tier before it is serialized or cached. */
export function projectRecipeForAccess(recipe: RecipeFamily, accessLevel: ContentAccessLevel): RecipeFamily {
  const familyAllowed = canAccess(recipe.access_level, accessLevel);
  const variations = recipe.variations.map((variation) => {
    if (!familyAllowed || !canAccess(variation.access_level, accessLevel)) {
      return lockVariationForAccess(variation, variation.access_level ?? recipe.access_level ?? "club");
    }
    const stepLocked = {
      ...variation,
      steps: variation.steps.map((step) => {
        const required = step.access_level ?? (step.is_pro_tip ? "club" : "public");
        return canAccess(required, accessLevel) ? step : lockStep(required);
      }),
    };
    if (accessLevel === "public" && (variation.pro_notes || variation.pro_notes_locked)) {
      return lockVariationForViewer(stepLocked, true);
    }
    return stepLocked;
  });

  if (!familyAllowed) {
    const {
      story_fa: _storyFa, story_en: _storyEn, nutrition: _nutrition, equipment: _equipment,
      tips: _tips, video_url: _videoUrl, why_works_fa: _whyFa, why_works_en: _whyEn,
      safety_fa: _safetyFa, safety_en: _safetyEn, care: _care, schedule: _schedule,
      faq: _faq, troubleshooting: _troubleshooting, temp_guide: _tempGuide,
      substitutions: _substitutions, brew_params: _brewParams, serve_params: _serveParams,
      related_recipe_ids: _relatedRecipes, related_article_ids: _relatedArticles,
      related_product_ids: _relatedProducts, related_tool_ids: _relatedTools,
      ...preview
    } = recipe;
    return {
      ...preview,
      story_fa: [],
      story_en: [],
      related_recipe_ids: [],
      related_article_ids: [],
      related_product_ids: [],
      related_tool_ids: [],
      content_locked: true,
      locked_summary: {
        step_count: recipe.variations.reduce((sum, v) => sum + v.steps.length, 0),
        has_pro_notes: recipe.variations.some((v) => Boolean(v.pro_notes || v.pro_notes_locked)),
        has_troubleshooting: Boolean(recipe.troubleshooting?.length),
      },
      variations,
    };
  }
  return { ...recipe, variations };
}

/** Public preview for locked article dossiers; body and takeaways never leave the server. */
export function projectArticleForAccess(article: Article, accessLevel: ContentAccessLevel): Article {
  if (canAccess(article.access_level, accessLevel)) return article;
  return {
    ...article,
    content_locked: true,
    locked_summary: {
      paragraph_count: article.body_fa.filter((block) => block.type === "paragraph").length,
      takeaways_count: article.takeaways?.length ?? 0,
    },
    body_fa: [],
    body_en: [],
    takeaways: [],
    related_tool_ids: [],
  };
}

/** Legacy callers that only know unlocked/member state. */
export function projectRecipeForViewer(
  recipe: RecipeFamily,
  unlocked: boolean,
  variationHasProNotes: readonly boolean[] = [],
): RecipeFamily {
  const projected = projectRecipeForAccess(recipe, unlocked ? "pro" : "public");
  if (unlocked) return projected;
  return {
    ...projected,
    variations: projected.variations.map((variation, index) =>
      lockVariationForViewer(
        variation,
        Boolean(variation.pro_notes || variation.pro_notes_locked || variationHasProNotes[index]),
      ),
    ),
  };
}

export function lockRecipeFamilyForFree(recipe: RecipeFamily): RecipeFamily {
  return projectRecipeForAccess(recipe, "public");
}
