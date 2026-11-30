import { NextResponse, type NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * GET /api/admin/blog
 *   List blog posts. Query:
 *     status   DRAFT | PUBLISHED | ARCHIVED | all (default all)
 *     limit    1-100 (default 50)
 *
 * Sprint 20.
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
  const statusRaw = url.searchParams.get("status");
  const status =
    statusRaw === "DRAFT" || statusRaw === "PUBLISHED" || statusRaw === "ARCHIVED"
      ? statusRaw
      : null;
  const limitRaw = parseInt(url.searchParams.get("limit") ?? "50", 10);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 50;

  const where: Prisma.BlogPostWhereInput = status ? { status } : {};

  const posts = await db.blogPost.findMany({
    where,
    orderBy: [
      { publishedAt: { sort: "desc", nulls: "last" } },
      { updatedAt: "desc" },
    ],
    take: limit,
    select: {
      id: true,
      slug: true,
      title: true,
      excerpt: true,
      status: true,
      publishedAt: true,
      serviceSlug: true,
      areaSlug: true,
      featuredAsset: { select: { id: true, publicId: true, secureUrl: true } },
      aiModel: true,
      aiGeneratedAt: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { assets: true } },
    },
  });

  return NextResponse.json({ ok: true, posts });
}
