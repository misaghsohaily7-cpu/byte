-- MEGA-PHASE R1 PART 1 — DATA REPAIRS (idempotent, declarative)
--
-- 1) RecipeVariation.measure_mode: explicit backfill per the vertical
--    matrix WHERE mode is NULL. Today this matches 0 rows (the column is
--    NOT NULL DEFAULT 'bakers') — kept as the declarative repair so the
--    invariant survives any out-of-band SQL edits. The code-side absence
--    fallback (defaultMeasureMode) stays intact.
UPDATE "RecipeVariation" vm
SET "measureMode" = CASE v."id"
  WHEN 'bakery'     THEN 'bakers'
  WHEN 'pastry'     THEN 'bakers'
  WHEN 'cooking'    THEN 'standard'
  WHEN 'health'     THEN 'standard'
  WHEN 'coffee'     THEN 'ratio'
  WHEN 'cold-bar'   THEN 'ratio'
  WHEN 'drinks'     THEN 'ratio'
  ELSE 'bakers'
END
FROM "Recipe" r
LEFT JOIN "Vertical" v ON v."id" = r."verticalId"
WHERE vm."recipeId" = r."id"
  AND vm."measureMode" IS NULL;

-- 2) Purge hydration-band tags (hyd-* / group=hydration) from every family
--    OUTSIDE bakery+pastry — m2m relation rows.
DELETE FROM "_RecipeToTag" rt
WHERE rt."B" IN (
  SELECT "id" FROM "Tag" WHERE "slug" LIKE 'hyd-%' OR "group" = 'hydration'
)
AND rt."A" IN (
  SELECT r."id" FROM "Recipe" r
  WHERE r."verticalId" IS NULL OR r."verticalId" NOT IN ('bakery', 'pastry')
);

-- 3) Same purge on the ORDERED tagSlugs JSON chip list (non-string
--    elements are preserved as-is; empty arrays stay valid).
UPDATE "Recipe" r
SET "tagSlugs" = x."clean"
FROM (
  SELECT r2."id",
    (
      SELECT COALESCE(jsonb_agg(e), '[]'::jsonb)
      FROM jsonb_array_elements(r2."tagSlugs") e
      WHERE NOT (jsonb_typeof(e) = 'string' AND e #>> '{}' LIKE 'hyd-%')
    ) AS "clean"
  FROM "Recipe" r2
  WHERE (r2."verticalId" IS NULL OR r2."verticalId" NOT IN ('bakery', 'pastry'))
    AND jsonb_typeof(r2."tagSlugs") = 'array'
) x
WHERE x."id" = r."id"
  AND x."clean" <> r."tagSlugs";
