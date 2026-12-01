-- Sprint 21.9: Admin-only internal project label + client name + address
-- NEVER included in public API responses. Admin-searchable only.

ALTER TABLE "Project" ADD COLUMN "internalTitle" TEXT;
ALTER TABLE "Project" ADD COLUMN "internalClient" TEXT;
ALTER TABLE "Project" ADD COLUMN "internalAddress" TEXT;

-- Trigram indexes for fast fuzzy admin search
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "Project_internalTitle_trgm_idx" ON "Project" USING GIN ("internalTitle" gin_trgm_ops);
CREATE INDEX "Project_internalClient_trgm_idx" ON "Project" USING GIN ("internalClient" gin_trgm_ops);
CREATE INDEX "Project_internalAddress_trgm_idx" ON "Project" USING GIN ("internalAddress" gin_trgm_ops);
