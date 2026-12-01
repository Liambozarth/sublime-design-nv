import { NextResponse, type NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * GET /api/admin/library
 *   Photo library browser for the project editor.
 *   Returns published Assets (images + videos) with optional search +
 *   service filter + exclude list.
 *
 *   Query:
 *     q              text search across title, alt, keywords, searchText
 *     service        filter by primaryServiceSlug
 *     exclude        comma-separated asset IDs already in the project
 *     limit          default 60, max 200
 *     cursor         keyset pagination (asset id)
 *     includeDrafts  "1" to also include unpublished assets
 *
 * Sprint 21.8.
 */
export async function GET(req: NextRequest) {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();
  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { ok: false, error: "DATABASE_URL is not configured." },
      { status: 503 },
    );
  }

  const url = req.nextUrl;
  const q = url.searchParams.get("q")?.trim() || null;
  const service = url.searchParams.get("service")?.trim() || null;
  const excludeRaw = url.searchParams.get("exclude") ?? "";
  const exclude = excludeRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const limitRaw = parseInt(url.searchParams.get("limit") ?? "60", 10);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 200) : 60;
  const cursor = url.searchParams.get("cursor")?.trim() || null;
  const includeDrafts = url.searchParams.get("includeDrafts") === "1";

  const and: Prisma.AssetWhereInput[] = [];
  if (!includeDrafts) and.push({ published: true });
  if (service) {
    and.push({
      OR: [
        { primaryServiceSlug: service },
        { tags: { some: { serviceType: { slug: service, tagType: "SERVICE" } } } },
      ],
    });
  }
  if (exclude.length > 0) {
    and.push({ id: { notIn: exclude } });
  }
  if (q) {
    const needle = q.toLowerCase();
    and.push({
      OR: [
        { searchText: { contains: needle, mode: "insensitive" } },
        { title: { contains: q, mode: "insensitive" } },
        { alt: { contains: q, mode: "insensitive" } },
        { keywords: { has: needle } },
      ],
    });
  }

  const where: Prisma.AssetWhereInput = and.length ? { AND: and } : {};

  const cursorArgs: Pick<Prisma.AssetFindManyArgs, "cursor" | "skip"> = cursor
    ? { cursor: { id: cursor }, skip: 1 }
    : {};

  const rows = await db.asset.findMany({
    where,
    orderBy: [
      { publishedAt: { sort: "desc", nulls: "last" } },
      { id: "desc" },
    ],
    take: limit + 1,
    ...cursorArgs,
    select: {
      id: true,
      publicId: true,
      secureUrl: true,
      kind: true,
      title: true,
      alt: true,
      width: true,
      height: true,
      primaryServiceSlug: true,
      areaSlug: true,
      published: true,
      projectLinks: { take: 1, select: { project: { select: { title: true } } } },
    },
  });

  const hasMore = rows.length > limit;
  const items = (hasMore ? rows.slice(0, limit) : rows).map((r) => ({
    id: r.id,
    publicId: r.publicId,
    secureUrl: r.secureUrl,
    kind: r.kind,
    title: r.title,
    alt: r.alt,
    width: r.width,
    height: r.height,
    primaryServiceSlug: r.primaryServiceSlug,
    areaSlug: r.areaSlug,
    published: r.published,
    linkedProjectTitle: r.projectLinks[0]?.project?.title ?? null,
  }));
  const nextCursor = hasMore ? items[items.length - 1].id : null;

  return NextResponse.json({ ok: true, items, nextCursor });
}
