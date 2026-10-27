ALTER TABLE "Recipe"
  ADD COLUMN "relatedToolIds" JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE "RecipeVariation"
  ADD COLUMN "relatedArticleIds" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN "relatedProductIds" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN "relatedToolIds" JSONB NOT NULL DEFAULT '[]'::jsonb;
