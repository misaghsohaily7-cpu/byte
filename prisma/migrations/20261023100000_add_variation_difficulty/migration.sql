-- A variation can override the recipe family's default difficulty.
-- NULL preserves the existing family-level behavior.
ALTER TABLE "RecipeVariation"
ADD COLUMN "difficulty" TEXT;
