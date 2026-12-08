ALTER TABLE "ContentPlaylist"
  ADD COLUMN "relatedToolIds" JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE "ContentPlaylistItem"
  ADD COLUMN "noteFa" TEXT,
  ADD COLUMN "noteEn" TEXT,
  ADD COLUMN "badgeFa" TEXT,
  ADD COLUMN "badgeEn" TEXT;
