-- Expand legacy playlists into bilingual, multi-content thematic collections.
-- Additive migration: preserves every existing playlist, item, slug and order.

ALTER TABLE "ContentPlaylist"
  ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'mixed',
  ADD COLUMN "layout" TEXT NOT NULL DEFAULT 'ordered',
  ADD COLUMN "coverImage" TEXT,
  ADD COLUMN "coverAltFa" TEXT,
  ADD COLUMN "coverAltEn" TEXT,
  ADD COLUMN "metaTitleFa" TEXT,
  ADD COLUMN "metaTitleEn" TEXT,
  ADD COLUMN "metaDescriptionFa" TEXT,
  ADD COLUMN "metaDescriptionEn" TEXT,
  ADD COLUMN "socialImage" TEXT,
  ADD COLUMN "showPageAfterEnd" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "createdById" TEXT,
  ADD COLUMN "pendingData" JSONB;

-- Keep each old collection's intent where it can be inferred from its actual
-- items; mixed collections remain mixed.
UPDATE "ContentPlaylist" p
SET "kind" = CASE
  WHEN EXISTS (SELECT 1 FROM "ContentPlaylistItem" i WHERE i."playlistId" = p."id" AND i."recipeId" IS NOT NULL)
   AND EXISTS (SELECT 1 FROM "ContentPlaylistItem" i WHERE i."playlistId" = p."id" AND i."articleId" IS NOT NULL) THEN 'mixed'
  WHEN EXISTS (SELECT 1 FROM "ContentPlaylistItem" i WHERE i."playlistId" = p."id" AND i."recipeId" IS NOT NULL) THEN 'recipe'
  WHEN EXISTS (SELECT 1 FROM "ContentPlaylistItem" i WHERE i."playlistId" = p."id" AND i."articleId" IS NOT NULL) THEN 'article'
  ELSE 'mixed'
END;

ALTER TABLE "ContentPlaylist"
  ADD CONSTRAINT "ContentPlaylist_kind_check" CHECK ("kind" IN ('recipe', 'article', 'product', 'mixed')),
  ADD CONSTRAINT "ContentPlaylist_layout_check" CHECK ("layout" IN ('ordered', 'grouped'));

ALTER TABLE "ContentPlaylist"
  ADD CONSTRAINT "ContentPlaylist_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "ContentPlaylist_createdById_published_updatedAt_idx"
  ON "ContentPlaylist"("createdById", "published", "updatedAt");

ALTER TABLE "ContentPlaylistItem" ADD COLUMN "productId" TEXT;
ALTER TABLE "ContentPlaylistItem" ADD COLUMN "contentType" TEXT;
ALTER TABLE "ContentPlaylistItem" ADD COLUMN "contentId" TEXT;
UPDATE "ContentPlaylistItem"
SET "contentType" = CASE WHEN "recipeId" IS NOT NULL THEN 'recipe'
                          WHEN "articleId" IS NOT NULL THEN 'article'
                          ELSE 'product' END,
    "contentId" = COALESCE("recipeId", "articleId", "productId");
ALTER TABLE "ContentPlaylistItem"
  ALTER COLUMN "contentType" SET NOT NULL,
  ALTER COLUMN "contentId" SET NOT NULL;
ALTER TABLE "ContentPlaylistItem" DROP CONSTRAINT "ContentPlaylistItem_one_content_target_check";
ALTER TABLE "ContentPlaylistItem"
  ADD CONSTRAINT "ContentPlaylistItem_one_content_target_check"
  CHECK (("recipeId" IS NOT NULL)::integer + ("articleId" IS NOT NULL)::integer + ("productId" IS NOT NULL)::integer <= 1),
  ADD CONSTRAINT "ContentPlaylistItem_content_identity_check"
  CHECK ("contentType" IN ('recipe', 'article', 'product')
    AND ("recipeId" IS NULL OR ("contentType" = 'recipe' AND "contentId" = "recipeId"))
    AND ("articleId" IS NULL OR ("contentType" = 'article' AND "contentId" = "articleId"))
    AND ("productId" IS NULL OR ("contentType" = 'product' AND "contentId" = "productId")));
CREATE UNIQUE INDEX "ContentPlaylistItem_playlistId_contentType_contentId_key"
  ON "ContentPlaylistItem"("playlistId", "contentType", "contentId");
CREATE UNIQUE INDEX "ContentPlaylistItem_playlistId_productId_key"
  ON "ContentPlaylistItem"("playlistId", "productId");
CREATE INDEX "ContentPlaylistItem_productId_idx" ON "ContentPlaylistItem"("productId");
ALTER TABLE "ContentPlaylistItem"
  ADD CONSTRAINT "ContentPlaylistItem_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ContentPlaylistItem"
  DROP CONSTRAINT "ContentPlaylistItem_recipeId_fkey",
  DROP CONSTRAINT "ContentPlaylistItem_articleId_fkey";
ALTER TABLE "ContentPlaylistItem"
  ADD CONSTRAINT "ContentPlaylistItem_recipeId_fkey"
  FOREIGN KEY ("recipeId") REFERENCES "Recipe"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "ContentPlaylistItem_articleId_fkey"
  FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "ContentPlaylistPlacement" (
  "id" TEXT NOT NULL,
  "playlistId" TEXT NOT NULL,
  "slot" TEXT NOT NULL,
  "placementKey" TEXT NOT NULL,
  "verticalId" TEXT,
  "position" INTEGER NOT NULL DEFAULT 0,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ContentPlaylistPlacement_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ContentPlaylistPlacement_slot_check" CHECK ("slot" IN ('home', 'index', 'vertical')),
  CONSTRAINT "ContentPlaylistPlacement_vertical_check" CHECK (("slot" = 'vertical' AND "verticalId" IS NOT NULL) OR ("slot" <> 'vertical' AND "verticalId" IS NULL)),
  CONSTRAINT "ContentPlaylistPlacement_key_check" CHECK ("placementKey" = CASE WHEN "slot" = 'vertical' THEN 'vertical:' || "verticalId" ELSE "slot" END),
  CONSTRAINT "ContentPlaylistPlacement_schedule_check" CHECK ("endsAt" IS NULL OR "startsAt" IS NULL OR "endsAt" > "startsAt")
);
CREATE UNIQUE INDEX "ContentPlaylistPlacement_playlistId_placementKey_key"
  ON "ContentPlaylistPlacement"("playlistId", "placementKey");
CREATE INDEX "ContentPlaylistPlacement_slot_enabled_position_idx"
  ON "ContentPlaylistPlacement"("slot", "enabled", "position");
CREATE INDEX "ContentPlaylistPlacement_verticalId_slot_enabled_position_idx"
  ON "ContentPlaylistPlacement"("verticalId", "slot", "enabled", "position");
CREATE INDEX "ContentPlaylistPlacement_startsAt_endsAt_idx"
  ON "ContentPlaylistPlacement"("startsAt", "endsAt");
ALTER TABLE "ContentPlaylistPlacement"
  ADD CONSTRAINT "ContentPlaylistPlacement_playlistId_fkey"
  FOREIGN KEY ("playlistId") REFERENCES "ContentPlaylist"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContentPlaylistPlacement"
  ADD CONSTRAINT "ContentPlaylistPlacement_verticalId_fkey"
  FOREIGN KEY ("verticalId") REFERENCES "Vertical"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Existing public playlists remain visible on the old index route by default.
INSERT INTO "ContentPlaylistPlacement" ("id", "playlistId", "slot", "placementKey", "position", "enabled", "updatedAt")
SELECT 'legacy-index-' || p."id", p."id", 'index', 'index',
       ROW_NUMBER() OVER (ORDER BY p."updatedAt" DESC, p."id") - 1,
       true, CURRENT_TIMESTAMP
FROM "ContentPlaylist" p
WHERE p."published" = true
  AND EXISTS (
    SELECT 1 FROM "ContentPlaylistItem" i
    WHERE i."playlistId" = p."id"
      AND (i."recipeId" IS NOT NULL OR i."articleId" IS NOT NULL)
  );

-- Preserve the old automatic vertical shelves for existing collections by
-- attaching them to the actual worlds of their curated, linked content.
WITH playlist_verticals AS (
  SELECT DISTINCT i."playlistId", r."verticalId" AS "verticalId"
  FROM "ContentPlaylistItem" i JOIN "Recipe" r ON r."id" = i."recipeId"
  WHERE i."recipeId" IS NOT NULL
  UNION
  SELECT DISTINCT i."playlistId", rv."B" AS "verticalId"
  FROM "ContentPlaylistItem" i
  JOIN "_RecipeSecondaryVerticals" rv ON rv."A" = i."recipeId"
  WHERE i."recipeId" IS NOT NULL
  UNION
  SELECT DISTINCT i."playlistId", a."verticalId" AS "verticalId"
  FROM "ContentPlaylistItem" i JOIN "Article" a ON a."id" = i."articleId"
  WHERE i."articleId" IS NOT NULL
  UNION
  SELECT DISTINCT i."playlistId", p."verticalId" AS "verticalId"
  FROM "ContentPlaylistItem" i JOIN "Product" p ON p."id" = i."productId"
  WHERE i."productId" IS NOT NULL AND p."verticalId" IS NOT NULL
), ordered_verticals AS (
  SELECT pv."playlistId", pv."verticalId",
         ROW_NUMBER() OVER (PARTITION BY pv."verticalId" ORDER BY cp."updatedAt" DESC, cp."id") - 1 AS "position"
  FROM playlist_verticals pv JOIN "ContentPlaylist" cp ON cp."id" = pv."playlistId"
  WHERE cp."published" = true
)
INSERT INTO "ContentPlaylistPlacement" ("id", "playlistId", "slot", "placementKey", "verticalId", "position", "enabled", "updatedAt")
SELECT 'legacy-vertical-' || ov."playlistId" || '-' || ov."verticalId",
       ov."playlistId", 'vertical', 'vertical:' || ov."verticalId", ov."verticalId", ov."position", true, CURRENT_TIMESTAMP
FROM ordered_verticals ov;
