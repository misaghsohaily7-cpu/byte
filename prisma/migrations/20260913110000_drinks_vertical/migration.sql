-- MEGA-PHASE R1 PART 2 — DRINKS VERTICAL (cold-bar → drinks)
-- The Vertical row keeps its identity: same color/tagline lineage, new id.
-- (id is the natural PK/slug — there is no slug column.) Children (recipes/
-- articles/products) are repointed before the old row is dropped, so no FK
-- ever dangles. Idempotent via ON CONFLICT / WHERE guards.

-- 1) copy cold-bar → drinks with the new bilingual names
INSERT INTO "Vertical" ("id", "nameFa", "nameEn", "color", "taglineFa", "taglineEn", "createdAt", "updatedAt")
SELECT 'drinks', 'نوشیدنی', 'Drinks', "color",
       'از چای گرم تا اسموتی سرد', 'Hot and cold drinks — blended, brewed, frozen',
       "createdAt", NOW()
FROM "Vertical" WHERE "id" = 'cold-bar'
ON CONFLICT ("id") DO UPDATE SET
  "nameFa" = EXCLUDED."nameFa",
  "nameEn" = EXCLUDED."nameEn",
  "taglineFa" = EXCLUDED."taglineFa",
  "taglineEn" = EXCLUDED."taglineEn",
  "updatedAt" = NOW();

-- 2) repoint every relation, then drop the old row
UPDATE "Recipe"  SET "verticalId" = 'drinks' WHERE "verticalId" = 'cold-bar';
UPDATE "Article" SET "verticalId" = 'drinks' WHERE "verticalId" = 'cold-bar';
UPDATE "Product" SET "verticalId" = 'drinks' WHERE "verticalId" = 'cold-bar';
DELETE FROM "Vertical" WHERE "id" = 'cold-bar';

-- 3) categories under drinks — tree pattern: parent slug mirrors the
--    vertical, children are the taxonomy leaves
INSERT INTO "Category" ("id", "slug", "nameFa", "nameEn", "priority", "metaTitleFa", "metaTitleEn", "createdAt", "updatedAt")
VALUES
  ('cat-drinks',      'drinks',      'نوشیدنی',     'Drinks',      6, 'نوشیدنی — بایت',       'Drinks — BYTE',      NOW(), NOW()),
  ('cat-warm-drinks', 'warm-drinks', 'نوشیدنی گرم', 'Warm Drinks', 0, 'نوشیدنی گرم — بایت',   'Warm Drinks — BYTE', NOW(), NOW()),
  ('cat-cold-drinks', 'cold-drinks', 'نوشیدنی سرد', 'Cold Drinks', 1, 'نوشیدنی سرد — بایت',   'Cold Drinks — BYTE', NOW(), NOW())
ON CONFLICT ("slug") DO UPDATE SET
  "nameFa" = EXCLUDED."nameFa",
  "nameEn" = EXCLUDED."nameEn";

UPDATE "Category" SET "parentId" = 'cat-drinks'
WHERE "slug" IN ('warm-drinks', 'cold-drinks') AND "parentId" IS NULL;

-- 4) existing drinks recipes default to cold-drinks
--    (printed for owner recategorization via audit; 0 rows today)
UPDATE "Recipe" SET "category" = 'cold-drinks'
WHERE "verticalId" = 'drinks' AND ("category" IS NULL OR "category" = '');
