-- Sprint 21.5: Category hero picker
-- Lets admin flag one Asset as the big cover image for /categories/[slug].

ALTER TABLE "Asset" ADD COLUMN "categoryHeroSlug" TEXT;

CREATE INDEX "Asset_categoryHeroSlug_idx" ON "Asset" ("categoryHeroSlug");
