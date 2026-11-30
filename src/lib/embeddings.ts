/**
 * OpenAI text-embedding-3-small wrapper + Asset embedding helpers.
 *
 * Sprint 19. Powers the semantic search in /api/search and extends the admin
 * asset search in /api/admin/assets?q=.
 *
 * Model: text-embedding-3-small
 *   - 1536 dimensions
 *   - $0.02 per 1M tokens (≈ 500 photos is pennies)
 *   - One of the best accuracy-per-dollar embedding models available
 *
 * Storage: Postgres pgvector column `Asset.embedding vector(1536)` with an
 * HNSW cosine-distance index. Reads and writes go through $queryRaw since
 * Prisma can't type vector columns directly.
 */

import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";

const OPENAI_EMBEDDINGS_URL = "https://api.openai.com/v1/embeddings";
const EMBEDDING_MODEL = "text-embedding-3-small";
export const EMBEDDING_DIMENSIONS = 1536;

export type EmbeddingSourceFields = {
  title?: string | null;
  description?: string | null;
  location?: string | null;
  primaryServiceSlug?: string | null;
  primaryServiceLabel?: string | null;
  areaSlug?: string | null;
  areaLabel?: string | null;
  materials?: string[] | null;
  keywords?: string[] | null;
  tags?: string[] | null;
};

/**
 * Build the natural-language source text that gets embedded.
 *
 * Shape it to look like a sentence a customer would type, so the asset
 * embedding and the query embedding live in the same semantic space.
 * Repeat the most important signals (service, area) because embeddings
 * weight by token frequency within the input.
 */
export function buildEmbeddingSource(fields: EmbeddingSourceFields): string {
  const parts: string[] = [];

  if (fields.title) parts.push(fields.title);

  const serviceLabel = fields.primaryServiceLabel || fields.primaryServiceSlug;
  const areaLabel = fields.areaLabel || fields.areaSlug;
  if (serviceLabel && areaLabel) {
    parts.push(`Custom ${serviceLabel} in ${areaLabel}, Las Vegas, Nevada.`);
  } else if (serviceLabel) {
    parts.push(`Custom ${serviceLabel} in Las Vegas, Nevada.`);
  }

  if (fields.description) parts.push(fields.description);
  if (fields.location) parts.push(`Location: ${fields.location}.`);

  const materials = (fields.materials ?? []).filter(Boolean);
  if (materials.length) parts.push(`Materials: ${materials.join(", ")}.`);

  const tags = (fields.tags ?? []).filter(Boolean);
  if (tags.length) parts.push(`Tags: ${tags.join(", ")}.`);

  const keywords = (fields.keywords ?? []).filter(Boolean);
  if (keywords.length) parts.push(`Keywords: ${keywords.join(", ")}.`);

  return parts.join(" ").replace(/\s+/g, " ").trim();
}

/**
 * Deterministic hash of the source text — lets us skip re-embedding on
 * approve when nothing searchable changed.
 */
export function hashEmbeddingSource(source: string): string {
  return createHash("sha256").update(source).digest("hex");
}

/**
 * Call OpenAI embeddings. Returns the 1536-dim float vector.
 *
 * Throws on configuration errors or API failures. Callers that want
 * best-effort should wrap in try/catch and continue on error — for
 * example, admin approve should not fail if OpenAI is down.
 */
export async function createEmbedding(source: string): Promise<number[]> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not set");
  }
  if (!source || !source.trim()) {
    throw new Error("Cannot embed empty source text");
  }

  const res = await fetch(OPENAI_EMBEDDINGS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: EMBEDDING_MODEL,
      input: source,
      dimensions: EMBEDDING_DIMENSIONS,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `OpenAI embeddings failed (${res.status}): ${errText.slice(0, 200)}`,
    );
  }

  const body = (await res.json()) as {
    data?: { embedding?: number[] }[];
  };
  const vec = body.data?.[0]?.embedding;
  if (!Array.isArray(vec) || vec.length !== EMBEDDING_DIMENSIONS) {
    throw new Error("OpenAI embeddings response missing or wrong-dim vector");
  }
  return vec;
}

/**
 * pgvector literal format: `'[0.1, 0.2, ...]'`.
 * Parameterised binding of vector literals via Prisma raw is unreliable
 * across drivers, so we stringify and splice as a quoted literal.
 *
 * Numbers are sanitised to finite values + fixed precision to protect
 * against NaN/Infinity leaking into the SQL.
 */
export function vectorToSqlLiteral(vec: number[]): string {
  const safe = vec.map((n) => {
    if (!Number.isFinite(n)) return "0";
    return n.toFixed(6);
  });
  return `[${safe.join(",")}]`;
}

/**
 * Write the embedding to an Asset row. Pure SQL via $executeRaw because
 * Prisma can't type the vector column.
 */
export async function writeAssetEmbedding(
  db: { $executeRaw: (query: Prisma.Sql) => Promise<number> },
  assetId: string,
  embedding: number[],
  sourceHash: string,
): Promise<void> {
  const literal = vectorToSqlLiteral(embedding);
  // We cast the text literal to vector inside the UPDATE. Using Prisma.sql
  // tagged template for the binding of assetId + hash; vector literal is
  // interpolated raw (it's self-sanitised above) because pgvector::vector
  // casts need the bare literal.
  const { Prisma: P } = await import("@prisma/client");
  await db.$executeRaw(
    P.sql`
      UPDATE "Asset"
      SET
        "embedding" = ${P.raw(`'${literal}'::vector`)},
        "embeddingUpdatedAt" = NOW(),
        "embeddingSourceHash" = ${sourceHash}
      WHERE "id" = ${assetId}
    `,
  );
}

/**
 * Convenience: build the source text, hash it, create the embedding,
 * and persist it to the Asset row. Returns `false` if the asset's
 * existing hash already matches (no OpenAI call made).
 */
export async function ensureAssetEmbedding(
  db: {
    $executeRaw: (query: Prisma.Sql) => Promise<number>;
    $queryRaw: <T = unknown>(query: Prisma.Sql) => Promise<T>;
  },
  assetId: string,
  fields: EmbeddingSourceFields,
  existingHash: string | null,
): Promise<{ embedded: boolean; sourceHash: string; source: string }> {
  const source = buildEmbeddingSource(fields);
  if (!source) {
    return { embedded: false, sourceHash: "", source: "" };
  }
  const sourceHash = hashEmbeddingSource(source);
  if (existingHash && existingHash === sourceHash) {
    return { embedded: false, sourceHash, source };
  }
  const embedding = await createEmbedding(source);
  await writeAssetEmbedding(db, assetId, embedding, sourceHash);
  return { embedded: true, sourceHash, source };
}

export type SemanticSearchHit = {
  id: string;
  distance: number; // cosine distance, 0 = identical, 2 = opposite
};

/**
 * Semantic search over published, embedded assets. Returns ids + distance
 * ordered by closest match, limited to `limit`.
 *
 * `extraFilterSql` is optional raw AND-clause that gets appended to the
 * WHERE. Callers must sanitise their inputs before passing. For now only
 * the published filter is enforced at the SQL level — higher-order filters
 * (service/area/material/kind) are applied by the caller post-query, or
 * passed in via the sanitised raw clause.
 */
export async function semanticSearch(
  db: {
    $queryRaw: <T = unknown>(query: Prisma.Sql) => Promise<T>;
  },
  queryVector: number[],
  options: {
    limit?: number;
    publishedOnly?: boolean;
    maxDistance?: number; // discard results with cosine distance > this
  } = {},
): Promise<SemanticSearchHit[]> {
  const { limit = 50, publishedOnly = true, maxDistance = 0.75 } = options;
  const literal = vectorToSqlLiteral(queryVector);
  const { Prisma: P } = await import("@prisma/client");

  const rows = await db.$queryRaw<SemanticSearchHit[]>(
    P.sql`
      SELECT
        "id",
        ("embedding" <=> ${P.raw(`'${literal}'::vector`)}) AS "distance"
      FROM "Asset"
      WHERE "embedding" IS NOT NULL
        ${publishedOnly ? P.sql`AND "published" = true` : P.empty}
      ORDER BY "embedding" <=> ${P.raw(`'${literal}'::vector`)}
      LIMIT ${limit}
    `,
  );

  return rows.filter((r) => Number(r.distance) <= maxDistance);
}
