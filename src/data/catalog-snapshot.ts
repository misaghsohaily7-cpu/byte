import type { ContentSnapshot } from "./content-reader";

import type { RecipeCardSummary, RecipeFamily } from "./types";

/**
 * The home page renders cards from the shared catalog snapshot too. Send only
 * the fields those cards display so selected recipes don't repeat all of
 * their variation formulas in the page payload.
 */
export function recipeCardSummary(recipe: RecipeFamily): RecipeCardSummary {
  return {
    slug: recipe.slug,
    title_fa: recipe.title_fa,
    title_en: recipe.title_en,
    vertical: recipe.vertical,
    category: recipe.category,
    difficulty: recipe.difficulty,
    prep_min: recipe.prep_min,
    cook_min: recipe.cook_min,
    description_fa: recipe.description_fa,
    description_en: recipe.description_en,
    image: recipe.image,
    tags: recipe.tags,
    partner: recipe.partner,
    variationCount: recipe.variations.length,
  };
}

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
      const {
        takeaways: _takeaways,
        meta_title_fa: _metaTitleFa,
        meta_title_en: _metaTitleEn,
        meta_description_fa: _metaDescriptionFa,
        meta_description_en: _metaDescriptionEn,
        ...catalogArticle
      } = article;
      return { ...catalogArticle, body_fa: [], body_en: [] };
    }),
    products: content.products.map(product => {
      const {
        images: _images,
        why_chose_fa: _whyChoseFa,
        why_chose_en: _whyChoseEn,
        meta_title_fa: _metaTitleFa,
        meta_title_en: _metaTitleEn,
        meta_description_fa: _metaDescriptionFa,
        meta_description_en: _metaDescriptionEn,
        ...catalogProduct
      } = product;
      return catalogProduct;
    }),
  };
}
