import type { ContentSnapshot } from "./content-reader";

import type { RecipeFamily } from "./types";

/** Keep fields used by shared cards, facets, and ingredient filtering. */
export function catalogRecipe(recipe: RecipeFamily): RecipeFamily {
  const {
    story_fa: _storyFa,
    story_en: _storyEn,
    nutrition: _nutrition,
    equipment: _equipment,
    tips: _tips,
    video_url: _videoUrl,
    why_works_fa: _whyWorksFa,
    why_works_en: _whyWorksEn,
    safety_fa: _safetyFa,
    safety_en: _safetyEn,
    care: _care,
    schedule: _schedule,
    faq: _faq,
    troubleshooting: _troubleshooting,
    temp_guide: _tempGuide,
    substitutions: _substitutions,
    brew_params: _brewParams,
    serve_params: _serveParams,
    ...cardAndFacetData
  } = recipe;

  return {
    ...cardAndFacetData,
    story_fa: [],
    story_en: [],
    variations: recipe.variations.map(variation => {
      const {
        steps: _steps,
        pro_notes: _proNotes,
        pro_notes_locked: _proNotesLocked,
        baking_profile: _bakingProfile,
        ...catalogVariation
      } = variation;
      return { ...catalogVariation, steps: [] };
    }),
  };
}

/** The shared catalog omits detail-only editorial bodies and guided data. */
export function catalogSnapshot(content: ContentSnapshot): ContentSnapshot {
  return {
    ...content,
    recipes: content.recipes.map(catalogRecipe),
    articles: content.articles.map(article => {
      const { takeaways: _takeaways, ...catalogArticle } = article;
      return { ...catalogArticle, body_fa: [], body_en: [] };
    }),
    products: content.products.map(product => {
      const {
        images: _images,
        why_chose_fa: _whyChoseFa,
        why_chose_en: _whyChoseEn,
        ...catalogProduct
      } = product;
      return catalogProduct;
    }),
  };
}
