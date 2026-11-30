import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";
import { findService } from "@/content/services";
import { findArea } from "@/content/areas";
import {
  buildEmbeddingSource,
  createEmbedding,
  hashEmbeddingSource,
  writeAssetEmbedding,
} from "@/lib/embeddings";

// Up to 50 assets per call. OpenAI embeddings are ~200ms each so this
// usually finishes in 10-15s; max duration 60s gives a safety margin.
export const maxDuration = 60;

const BATCH_LIMIT = 50;

type BatchResult = {
  ok: boolean;
  processed: number;
  skipped: number;
  failed: number;
  failures: { id: string; error: string }[];
  remaining: number;
};

/**
 * Admin-only. Backfills the `embedding` column for Assets that don't have
 * one yet, or whose source hash no longer matches their text content.
 *
 * Call repeatedly (returns `remaining`) until `remaining === 0`.
 *
 * Query params:
 *   limit     — max batch size (default 25, max 50)
 *   force     — "true" to re-embed everything, not just missing/stale
 *   published — "all" (default) | "true" | "false" — filter the pool
 */
export async function POST(req: NextRequest) {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { ok: false, error: "DATABASE_URL is not configured." },
      { status: 503 },
    );
  }
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json(
      { ok: false, error: "OPENAI_API_KEY is not set." },
      { status: 503 },
    );
  }

  const url = req.nextUrl;
  const limitRaw = parseInt(url.searchParams.get("limit") ?? "25", 10);
  const limit = Number.isFinite(limitRaw)
    ? Math.min(Math.max(limitRaw, 1), BATCH_LIMIT)
    : 25;
  const force = url.searchParams.get("force") === "true";
  const publishedFilter = url.searchParams.get("published");

  // Which rows need work?
  //  - force: everything matching published filter
  //  - default: rows with no embedding (embeddingUpdatedAt IS NULL)
  // The hash-based re-embed happens inside the loop, not here — we only
  // pre-filter to "has nothing" to keep the SELECT cheap.
  const publishedWhere =
    publishedFilter === "true"
      ? { published: true }
      : publishedFilter === "false"
        ? { published: false }
        : {};

  const candidates = await db.asset.findMany({
    where: {
      ...publishedWhere,
      ...(force ? {} : { embeddingUpdatedAt: null }),
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      title: true,
      description: true,
      location: true,
      primaryServiceSlug: true,
      areaSlug: true,
      materials: true,
      keywords: true,
      embeddingSourceHash: true,
      tags: {
        select: {
          serviceType: { select: { title: true } },
        },
      },
    },
  });

  const totalRemaining = await db.asset.count({
    where: {
      ...publishedWhere,
      ...(force ? {} : { embeddingUpdatedAt: null }),
    },
  });

  const result: BatchResult = {
    ok: true,
    processed: 0,
    skipped: 0,
    failed: 0,
    failures: [],
    remaining: totalRemaining,
  };

  for (const asset of candidates) {
    try {
      const sourceFields = {
        title: asset.title,
        description: asset.description,
        location: asset.location,
        primaryServiceSlug: asset.primaryServiceSlug,
        primaryServiceLabel: asset.primaryServiceSlug
          ? (findService(asset.primaryServiceSlug)?.shortTitle ?? null)
          : null,
        areaSlug: asset.areaSlug,
        areaLabel: asset.areaSlug ? (findArea(asset.areaSlug)?.name ?? null) : null,
        materials: asset.materials,
        keywords: asset.keywords,
        tags: asset.tags.map((t) => t.serviceType.title),
      };

      const source = buildEmbeddingSource(sourceFields);
      if (!source) {
        result.skipped += 1;
        continue;
      }

      const sourceHash = hashEmbeddingSource(source);
      if (!force && asset.embeddingSourceHash === sourceHash) {
        result.skipped += 1;
        continue;
      }

      const embedding = await createEmbedding(source);
      await writeAssetEmbedding(db, asset.id, embedding, sourceHash);
      result.processed += 1;
    } catch (error) {
      result.failed += 1;
      result.failures.push({
        id: asset.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  // Re-count what's still pending after this batch
  result.remaining = await db.asset.count({
    where: {
      ...publishedWhere,
      ...(force ? {} : { embeddingUpdatedAt: null }),
    },
  });

  return NextResponse.json(result);
}

/**
 * GET: status check — how many assets have embeddings, how many don't.
 */
export async function GET() {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();

  const [total, embedded, publishedTotal, publishedEmbedded] = await Promise.all([
    db.asset.count(),
    db.asset.count({ where: { embeddingUpdatedAt: { not: null } } }),
    db.asset.count({ where: { published: true } }),
    db.asset.count({
      where: { published: true, embeddingUpdatedAt: { not: null } },
    }),
  ]);

  return NextResponse.json({
    ok: true,
    total,
    embedded,
    missing: total - embedded,
    publishedTotal,
    publishedEmbedded,
    publishedMissing: publishedTotal - publishedEmbedded,
  });
}
