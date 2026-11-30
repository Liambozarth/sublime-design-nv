import { NextResponse, type NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";
import { slugify } from "@/lib/seo";
import { uniqueBlogSlug } from "@/lib/blog/generate";

type Params = { params: { id: string } };

// Fields admin can update
type PatchBody = {
  title?: string;
  slug?: string;
  excerpt?: string | null;
  bodyMarkdown?: string;
  status?: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  serviceSlug?: string | null;
  areaSlug?: string | null;
  featuredAssetId?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
};

const EDITABLE_FIELDS: (keyof PatchBody)[] = [
  "title",
  "slug",
  "excerpt",
  "bodyMarkdown",
  "status",
  "serviceSlug",
  "areaSlug",
  "featuredAssetId",
  "seoTitle",
  "seoDescription",
];

const VALID_STATUSES = new Set(["DRAFT", "PUBLISHED", "ARCHIVED"]);

/**
 * GET /api/admin/blog/[id] — full post for the editor
 */
export async function GET(_req: NextRequest, { params }: Params) {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();

  const post = await db.blogPost.findUnique({
    where: { id: params.id },
    include: {
      featuredAsset: { select: { id: true, publicId: true, secureUrl: true, title: true } },
      assets: {
        orderBy: { position: "asc" },
        include: {
          asset: {
            select: {
              id: true,
              publicId: true,
              secureUrl: true,
              title: true,
              alt: true,
            },
          },
        },
      },
    },
  });

  if (!post) {
    return NextResponse.json({ ok: false, error: "NOT_FOUND" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, post });
}

/**
 * PATCH /api/admin/blog/[id] — partial update. Only allowlisted fields.
 */
export async function PATCH(req: NextRequest, { params }: Params) {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();

  let body: PatchBody;
  try {
    body = (await req.json()) as PatchBody;
  } catch {
    return NextResponse.json(
      { ok: false, error: "INVALID_JSON" },
      { status: 400 },
    );
  }

  const data: Prisma.BlogPostUpdateInput = {};
  for (const field of EDITABLE_FIELDS) {
    if (field in body) {
      const value = body[field];
      if (field === "status") {
        if (typeof value === "string" && VALID_STATUSES.has(value)) {
          data.status = value as Prisma.BlogPostUpdateInput["status"];
          // Automatically stamp publishedAt the first time we move to PUBLISHED
          if (value === "PUBLISHED") {
            const existing = await db.blogPost.findUnique({
              where: { id: params.id },
              select: { publishedAt: true },
            });
            if (!existing?.publishedAt) {
              data.publishedAt = new Date();
            }
          } else if (value === "ARCHIVED") {
            // Clear publishedAt on archive so it falls off indexes
            data.publishedAt = null;
          }
        } else {
          return NextResponse.json(
            { ok: false, error: "INVALID_STATUS" },
            { status: 400 },
          );
        }
      } else if (field === "slug") {
        const raw = typeof value === "string" ? value.trim() : "";
        if (!raw) {
          return NextResponse.json(
            { ok: false, error: "INVALID_SLUG" },
            { status: 400 },
          );
        }
        const normalized = slugify(raw).slice(0, 80);
        // Check uniqueness — skip if it matches the current record
        const existing = await db.blogPost.findUnique({
          where: { slug: normalized },
          select: { id: true },
        });
        if (existing && existing.id !== params.id) {
          // Append -2 etc.
          const unique = await uniqueBlogSlug(db, normalized);
          data.slug = unique;
        } else {
          data.slug = normalized;
        }
      } else if (field === "featuredAssetId") {
        data.featuredAsset =
          typeof value === "string" && value
            ? { connect: { id: value } }
            : { disconnect: true };
      } else {
        // Direct string / nullable string passthrough with blank → null
        const normalized =
          typeof value === "string" ? value.trim() : value === null ? null : undefined;
        if (normalized !== undefined) {
          (data as Record<string, unknown>)[field] = normalized === "" ? null : normalized;
        }
      }
    }
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json(
      { ok: false, error: "NO_FIELDS" },
      { status: 400 },
    );
  }

  try {
    const updated = await db.blogPost.update({
      where: { id: params.id },
      data,
      select: {
        id: true,
        slug: true,
        title: true,
        status: true,
        publishedAt: true,
        updatedAt: true,
      },
    });
    return NextResponse.json({ ok: true, item: updated });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "P2025") {
      return NextResponse.json(
        { ok: false, error: "NOT_FOUND" },
        { status: 404 },
      );
    }
    if (code === "P2002") {
      return NextResponse.json(
        { ok: false, error: "UNIQUE_CONSTRAINT" },
        { status: 409 },
      );
    }
    throw err;
  }
}

/**
 * DELETE /api/admin/blog/[id] — hard-delete the post. Assets stay.
 */
export async function DELETE(_req: NextRequest, { params }: Params) {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();

  try {
    await db.blogPost.delete({ where: { id: params.id } });
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "P2025") {
      return NextResponse.json(
        { ok: false, error: "NOT_FOUND" },
        { status: 404 },
      );
    }
    throw err;
  }
}
