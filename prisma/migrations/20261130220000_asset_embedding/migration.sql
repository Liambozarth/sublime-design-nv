-- Sprint 19: Semantic search via pgvector

-- Enable pgvector extension (Railway Postgres includes it; command is idempotent)
CREATE EXTENSION IF NOT EXISTS vector;

-- AlterTable: add embedding + tracking fields.
-- Uses 1536-dim vector for OpenAI text-embedding-3-small.
ALTER TABLE "Asset" ADD COLUMN "embedding" vector(1536);
ALTER TABLE "Asset" ADD COLUMN "embeddingUpdatedAt" TIMESTAMP(3);
ALTER TABLE "Asset" ADD COLUMN "embeddingSourceHash" TEXT;

-- HNSW index for fast approximate nearest neighbour search with cosine distance.
-- Parameters chosen for "hundreds of photos" scale with headroom to thousands.
-- `vector_cosine_ops` gives cosine distance (1 - cosine similarity); smaller = more similar.
CREATE INDEX "Asset_embedding_hnsw_idx"
  ON "Asset"
  USING hnsw ("embedding" vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);
