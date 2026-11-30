import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { createEmbedding, semanticSearch } from "@/lib/embeddings";
import { checkRateLimit, getClientIdentifier } from "@/lib/rateLimit";

/**
 * Public semantic search over published Assets.
 *
 * Query params:
 *   q      — natural-language query (required)
 *   limit  — default 24, max 60
 *
 * Shape:
 *   { ok, items: [...asset fields], mode: "semantic" | "fallback" }
 *
 * Mode "semantic" is the pgvector path. Mode "fallback" fires when
 * OPENAI_API_KEY is missing OR the embedding call fails OR no assets
 * with embeddings match — it degrades to a pg_trgm `searchText`
 * ILIKE query so the endpoint never 500s on the user.
 *
 * Rate-limited per client IP to protect the OpenAI budget.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const limitRaw = parseInt(searchParams.get("limit") ?? "24", 10);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 60) : 24;

  if (!q) {
    return NextResponse.json({ ok: true, items: [], mode: "empty" });
  }

  // Rate limit: public endpoint hitting OpenAI
  const ip = getClientIdentifier(req);
  const limit_result = await checkRateLimit(`search:${ip}`);
  if (!limit_result.success) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded. Try again shortly." },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.max(1, Math.round((limit_result.reset - Date.now()) / 1000))),
          "X-RateLimit-Limit": String(limit_result.limit),
          "X-RateLimit-Remaining": String(limit_result.remaining),
        },
      },
    );
  }

  let mode: "semantic" | "fallback" = "fallback";
  let hitIds: string[] = [];
  const distanceById = new Map<string, number>();

  if (process.env.OPENAI_API_KEY) {
    try {
      const queryVector = await createEmbedding(q);
      const hits = await semanticSearch(db, queryVector, {
        limit,
        publishedOnly: true,
        maxDistance: 0.8, // fairly permissive; fine-grained ranking stays
      });
      if (hits.length > 0) {
        mode = "semantic";
        hitIds = hits.map((h) => h.id);
        for (const h of hits) distanceById.set(h.id, h.distance);
      }
    } catch (error) {
      console.error(
        "[search] semantic path failed, falling back:",
        error instanceof Error ? error.message : error,
      );
    }
  }

  // Fallback: pg_trgm searchText match + title + keywords
  if (mode === "fallback") {
    const lowered = q.toLowerCase();
    const where: Prisma.AssetWhereInput = {
      published: true,
      OR: [
        { searchText: { contains: lowered, mode: "insensitive" } },
        { title: { contains: q, mode: "insensitive" } },
        { keywords: { has: lowered } },
      ],
    };
    const rows = await db.asset.findMany({
      where,
      orderBy: [
        { publishedAt: { sort: "desc", nulls: "last" } },
        { id: "desc" },
      ],
      take: limit,
      select: { id: true },
    });
    hitIds = rows.map((r) => r.id);
  }

  if (hitIds.length === 0) {
    return NextResponse.json({ ok: true, items: [], mode });
  }

  // Fetch the display-ready rows. Order by the hit sequence so semantic
  // ranking is preserved client-side.
  const rows = await db.asset.findMany({
    where: { id: { in: hitIds }, published: true },
    select: {
      id: true,
      secureUrl: true,
      kind: true,
      alt: true,
      title: true,
      description: true,
      width: true,
      height: true,
      publicId: true,
      primaryServiceSlug: true,
      areaSlug: true,
      projectLinks: {
        take: 1,
        select: {
          project: {
            select: {
              title: true,
              slug: true,
              location: true,
              serviceSlug: true,
              areaSlug: true,
            },
          },
        },
      },
    },
  });

  // Preserve semantic ranking order
  const byId = new Map(rows.map((r) => [r.id, r]));
  const ordered = hitIds.map((id) => byId.get(id)).filter(Boolean) as typeof rows;

  const items = ordered.map((a) => ({
    id: a.id,
    url: a.secureUrl,
    secureUrl: a.secureUrl,
    publicId: a.publicId,
    kind: a.kind,
    alt: a.alt,
    title: a.title,
    description: a.description,
    width: a.width,
    height: a.height,
    service: a.primaryServiceSlug,
    area: a.areaSlug,
    project: a.projectLinks[0]?.project ?? null,
    ...(distanceById.has(a.id) ? { distance: distanceById.get(a.id) } : {}),
  }));

  return NextResponse.json({ ok: true, items, mode });
}
