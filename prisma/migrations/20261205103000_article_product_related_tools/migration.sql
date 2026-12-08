ALTER TABLE "Article"
  ADD COLUMN "relatedToolIds" JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE "Product"
  ADD COLUMN "relatedToolIds" JSONB NOT NULL DEFAULT '[]'::jsonb;
