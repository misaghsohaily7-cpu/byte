ALTER TABLE "RecipeVariation" ADD COLUMN "servings" INTEGER;
ALTER TABLE "RecipeVariation" ADD CONSTRAINT "RecipeVariation_servings_positive" CHECK ("servings" IS NULL OR "servings" > 0);
CREATE TABLE "_RecipeSecondaryVerticals" (
  "A" TEXT NOT NULL REFERENCES "Recipe"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "B" TEXT NOT NULL REFERENCES "Vertical"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "_RecipeSecondaryVerticals_AB_pkey" PRIMARY KEY ("A", "B")
);
CREATE INDEX "_RecipeSecondaryVerticals_B_index" ON "_RecipeSecondaryVerticals"("B");
