-- Editorial playlists group published recipes and articles in a curated order.
-- New playlists are drafts until an editor explicitly publishes them.
CREATE TABLE "ContentPlaylist" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "titleFa" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "descriptionFa" TEXT,
    "descriptionEn" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ContentPlaylist_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ContentPlaylistItem" (
    "id" TEXT NOT NULL,
    "playlistId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "recipeId" TEXT,
    "articleId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ContentPlaylistItem_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ContentPlaylistItem_one_content_target_check"
      CHECK (("recipeId" IS NOT NULL)::integer + ("articleId" IS NOT NULL)::integer = 1)
);

CREATE UNIQUE INDEX "ContentPlaylist_slug_key" ON "ContentPlaylist"("slug");
CREATE INDEX "ContentPlaylist_published_updatedAt_idx" ON "ContentPlaylist"("published", "updatedAt");
CREATE UNIQUE INDEX "ContentPlaylistItem_playlistId_position_key" ON "ContentPlaylistItem"("playlistId", "position");
CREATE UNIQUE INDEX "ContentPlaylistItem_playlistId_recipeId_key" ON "ContentPlaylistItem"("playlistId", "recipeId");
CREATE UNIQUE INDEX "ContentPlaylistItem_playlistId_articleId_key" ON "ContentPlaylistItem"("playlistId", "articleId");
CREATE INDEX "ContentPlaylistItem_recipeId_idx" ON "ContentPlaylistItem"("recipeId");
CREATE INDEX "ContentPlaylistItem_articleId_idx" ON "ContentPlaylistItem"("articleId");

ALTER TABLE "ContentPlaylistItem"
  ADD CONSTRAINT "ContentPlaylistItem_playlistId_fkey"
  FOREIGN KEY ("playlistId") REFERENCES "ContentPlaylist"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContentPlaylistItem"
  ADD CONSTRAINT "ContentPlaylistItem_recipeId_fkey"
  FOREIGN KEY ("recipeId") REFERENCES "Recipe"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContentPlaylistItem"
  ADD CONSTRAINT "ContentPlaylistItem_articleId_fkey"
  FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;
