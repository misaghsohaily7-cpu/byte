ALTER TABLE "RecipeVariation" ADD COLUMN "authorId" TEXT;

-- Preserve existing public attribution while moving it from the family to each variation.
UPDATE "RecipeVariation" AS variation
SET "authorId" = recipe."authorId"
FROM "Recipe" AS recipe
WHERE variation."recipeId" = recipe."id"
  AND recipe."authorId" IS NOT NULL;

CREATE INDEX "RecipeVariation_authorId_published_idx" ON "RecipeVariation"("authorId", "published");

ALTER TABLE "RecipeVariation"
ADD CONSTRAINT "RecipeVariation_authorId_fkey"
FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
