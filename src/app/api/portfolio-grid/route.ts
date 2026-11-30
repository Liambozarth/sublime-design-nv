import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

/**
 * Public portfolio grid feed. Powers the homepage MasonryGrid and the
 * filterable /gallery page.
 *
 * Query params:
 *   limit     — default 60, max 100
 *   cursor    — keyset pagination (asset id)
 *   q         — free-text search (pg_trgm via searchText, falls back to title + keywords)
 *   service   — filter by primaryServiceSlug OR AssetTag of tagType=SERVICE
 *   context   — filter by AssetTag of tagType=CONTEXT
 *   area      — filter by areaSlug
 *   material  — matches materials[] contains OR assetMaterial.name ILIKE
 *   kind      — "IMAGE" | "VIDEO" | "all" (default all)
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);

  const limitRaw = parseInt(searchParams.get("limit") ?? "60", 10);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 60;
  const cursor = searchParams.get("cursor")?.trim() || null;

  const q = searchParams.get("q")?.trim() || null;
  const service = searchParams.get("service")?.trim() || null;
  const context = searchParams.get("context")?.trim() || null;
  const area = searchParams.get("area")?.trim() || null;
  const material = searchParams.get("material")?.trim() || null;
  const finish = searchParams.get("finish")?.trim() || null;
  const color = searchParams.get("color")?.trim() || null; // "brand:code"
  const kindRaw = searchParams.get("kind");
  const kind =
    kindRaw === "IMAGE" || kindRaw === "VIDEO" ? kindRaw : null;

  const and: Prisma.AssetWhereInput[] = [{ published: true }];

  if (kind) {
    and.push({ kind });
  }

  if (service) {
    and.push({
      OR: [
        { primaryServiceSlug: service },
        {
          tags: {
            some: { serviceType: { slug: service, tagType: "SERVICE" } },
          },
        },
      ],
    });
  }

  if (context) {
    and.push({
      tags: {
        some: { serviceType: { slug: context, tagType: "CONTEXT" } },
      },
    });
  }

  if (area) {
    and.push({ areaSlug: area });
  }

  if (material) {
    and.push({
      OR: [
        { materials: { has: material } },
        {
          assetMaterial: { name: { contains: material, mode: "insensitive" } },
        },
      ],
    });
  }

  if (finish) {
    and.push({ finish });
  }

  if (color) {
    // color param is "brand:code" (lowercased). Split, match case-insensitively.
    const [brand, code] = color.split(":");
    if (brand && code) {
      and.push({
        paintColors: {
          some: {
            paintColor: {
              brand: { equals: brand, mode: "insensitive" },
              code: { equals: code, mode: "insensitive" },
            },
          },
        },
      });
    }
  }

  if (q) {
    and.push({
      OR: [
        { searchText: { contains: q.toLowerCase(), mode: "insensitive" } },
        { title: { contains: q, mode: "insensitive" } },
        { keywords: { has: q.toLowerCase() } },
      ],
    });
  }

  const where: Prisma.AssetWhereInput = { AND: and };

  const cursorArgs: Pick<Prisma.AssetFindManyArgs, "cursor" | "skip"> = cursor
    ? { cursor: { id: cursor }, skip: 1 }
    : {};

  const assets = await db.asset.findMany({
    where,
    orderBy: [
      { publishedAt: { sort: "desc", nulls: "last" } },
      { id: "desc" },
    ],
    take: limit + 1,
    ...cursorArgs,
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

  const hasMore = assets.length > limit;
  const items = hasMore ? assets.slice(0, limit) : assets;
  const nextCursor = hasMore ? items[items.length - 1].id : null;

  const result = items.map((a) => ({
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
  }));

  // The homepage MasonryGrid consumes the array form. Return the
  // array directly when no pagination params are present to keep
  // backwards compat, and the enriched envelope otherwise.
  const hasPaginationOrFilters =
    cursor !== null ||
    q !== null ||
    service !== null ||
    context !== null ||
    area !== null ||
    material !== null ||
    finish !== null ||
    color !== null ||
    kindRaw !== null;

  if (!hasPaginationOrFilters) {
    return NextResponse.json(result);
  }

  return NextResponse.json({
    ok: true,
    items: result,
    nextCursor,
  });
}
