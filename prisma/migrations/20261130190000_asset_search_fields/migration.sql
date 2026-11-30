-- Sprint 18: Asset search + filtering fields

-- AlterTable
ALTER TABLE "Asset" ADD COLUMN "keywords" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Asset" ADD COLUMN "publishedAt" TIMESTAMP(3);
ALTER TABLE "Asset" ADD COLUMN "searchText" TEXT;

-- Backfill publishedAt from updatedAt for currently-published rows
UPDATE "Asset"
SET "publishedAt" = "updatedAt"
WHERE "published" = true AND "publishedAt" IS NULL;

-- Backfill searchText as lowercased concat of existing text fields
UPDATE "Asset"
SET "searchText" = LOWER(
  COALESCE("title", '') || ' ' ||
  COALESCE("description", '') || ' ' ||
  COALESCE("location", '') || ' ' ||
  COALESCE("primaryServiceSlug", '') || ' ' ||
  COALESCE("areaSlug", '') || ' ' ||
  COALESCE(array_to_string("materials", ' '), '')
)
WHERE "searchText" IS NULL;

-- CreateIndex (search + filter composites)
CREATE INDEX "Asset_published_publishedAt_idx" ON "Asset"("published", "publishedAt" DESC);
CREATE INDEX "Asset_primaryServiceSlug_published_idx" ON "Asset"("primaryServiceSlug", "published");
CREATE INDEX "Asset_areaSlug_published_idx" ON "Asset"("areaSlug", "published");
CREATE INDEX "Asset_reviewStatus_published_idx" ON "Asset"("reviewStatus", "published");

-- CreateIndex (GIN on keywords array for array-contains queries)
CREATE INDEX "Asset_keywords_idx" ON "Asset" USING GIN ("keywords");

-- Enable pg_trgm extension for fuzzy text search
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateIndex (GIN trigram on searchText for fuzzy ILIKE %q% searches)
CREATE INDEX "Asset_searchText_trgm_idx" ON "Asset" USING GIN ("searchText" gin_trgm_ops);
