-- Sprint 21: Finish filter for the photo gallery
-- Free-form string so admin can add new finish types without a migration.
-- Expected values: stain-grade | paint-grade | natural-clear | matte | satin | gloss | mixed.

ALTER TABLE "Asset" ADD COLUMN "finish" TEXT;

CREATE INDEX "Asset_finish_published_idx" ON "Asset" ("finish", "published");
