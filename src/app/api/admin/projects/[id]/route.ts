import { ProjectStatus } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { findArea } from "@/content/areas";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";
import { updateProjectRecord } from "@/lib/projectRecords.server";
import { isServiceTagSlug } from "@/lib/serviceTags";

/**
 * GET /api/admin/projects/[id]
 *   Full project record with its linked assets, in position order.
 *   Used by the project editor at /admin/projects/[id]/edit.
 *
 * Sprint 21.8.
 */
export async function GET(
  _request: NextRequest,
  context: { params: { id: string } },
) {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();
  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { ok: false, error: "DATABASE_URL is not configured." },
      { status: 503 },
    );
  }

  const project = await db.project.findUnique({
    where: { id: context.params.id },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      serviceSlug: true,
      areaSlug: true,
      location: true,
      status: true,
      published: true,
      coverAssetId: true,
      updatedAt: true,
      // Sprint 21.9 — admin-only fields. Safe to return from admin API.
      internalTitle: true,
      internalClient: true,
      internalAddress: true,
      assets: {
        orderBy: { position: "asc" },
        select: {
          position: true,
          asset: {
            select: {
              id: true,
              publicId: true,
              secureUrl: true,
              kind: true,
              alt: true,
              title: true,
              width: true,
              height: true,
              primaryServiceSlug: true,
              areaSlug: true,
              categoryHeroSlug: true,
            },
          },
        },
      },
    },
  });

  if (!project) {
    return NextResponse.json({ ok: false, error: "Project not found" }, { status: 404 });
  }

  return NextResponse.json({
    ok: true,
    project: {
      ...project,
      assets: project.assets.map((a) => ({ ...a.asset, position: a.position })),
    },
  });
}

type UpdateProjectBody = {
  title?: string;
  slug?: string;
  description?: string;
  serviceSlug?: string;
  areaSlug?: string;
  location?: string;
  status?: ProjectStatus;
  published?: boolean;
  featured?: boolean;
  homepageSpotlight?: boolean;
  heroEligible?: boolean;
  spotlightRank?: number | null;
  primaryCtaLabel?: string | null;
  primaryCtaHref?: string | null;
  testimonialPresent?: boolean;
  completionYear?: number | null;
  completionMonth?: number | null;
  internalNotes?: string | null;
  featuredReason?: string | null;
  coverAssetId?: string | null;
  assetIds?: string[];
  // Sprint 21.9
  internalTitle?: string | null;
  internalClient?: string | null;
  internalAddress?: string | null;
};

function validateProjectBody(body: UpdateProjectBody) {
  const title = body.title?.trim();
  if (!title) {
    return { ok: false as const, error: "title is required." };
  }

  if (body.serviceSlug?.trim() && !isServiceTagSlug(body.serviceSlug.trim())) {
    return { ok: false as const, error: "A valid service is required." };
  }

  if (body.areaSlug?.trim() && !findArea(body.areaSlug.trim())) {
    return { ok: false as const, error: "A valid area is required." };
  }

  if (!body.assetIds?.length) {
    return { ok: false as const, error: "A project needs at least one linked asset." };
  }

  return { ok: true as const };
}

export async function PATCH(
  request: NextRequest,
  context: { params: { id: string } },
) {
  if (!(await requireAdminApiSession())) {
    return unauthorizedResponse();
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { ok: false, error: "DATABASE_URL is not configured." },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as UpdateProjectBody;
  const validation = validateProjectBody(body);
  if (!validation.ok) {
    return NextResponse.json({ ok: false, error: validation.error }, { status: 400 });
  }

  try {
    const project = await updateProjectRecord(context.params.id, {
      title: body.title!.trim(),
      slug: body.slug?.trim() || undefined,
      description: body.description?.trim() || null,
      serviceSlug: body.serviceSlug?.trim() || null,
      areaSlug: body.areaSlug?.trim() || null,
      location: body.location?.trim() || null,
      status: body.status,
      published: Boolean(body.published),
      featured: Boolean(body.featured),
      homepageSpotlight: Boolean(body.homepageSpotlight),
      heroEligible: Boolean(body.heroEligible),
      spotlightRank:
        typeof body.spotlightRank === "number" ? body.spotlightRank : null,
      primaryCtaLabel: body.primaryCtaLabel?.trim() || null,
      primaryCtaHref: body.primaryCtaHref?.trim() || null,
      testimonialPresent: Boolean(body.testimonialPresent),
      completionYear:
        typeof body.completionYear === "number" ? body.completionYear : null,
      completionMonth:
        typeof body.completionMonth === "number" ? body.completionMonth : null,
      internalNotes: body.internalNotes?.trim() || null,
      featuredReason: body.featuredReason?.trim() || null,
      coverAssetId: body.coverAssetId?.trim() || null,
      assetIds: body.assetIds,
      // Admin-only labels
      internalTitle: body.internalTitle?.trim() || null,
      internalClient: body.internalClient?.trim() || null,
      internalAddress: body.internalAddress?.trim() || null,
    });

    return NextResponse.json({ ok: true, project });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update project.";
    const status =
      message === "PROJECT_NOT_FOUND"
        ? 404
        : message === "INVALID_ASSET_IDS" ||
            message === "INVALID_COVER_ASSET" ||
            message === "INVALID_SLUG"
          ? 400
          : 500;

    return NextResponse.json({ ok: false, error: message }, { status });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: { id: string } },
) {
  void request;

  if (!(await requireAdminApiSession())) {
    return unauthorizedResponse();
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { ok: false, error: "DATABASE_URL is not configured." },
      { status: 503 },
    );
  }

  try {
    await db.project.delete({
      where: { id: context.params.id },
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Project not found." }, { status: 404 });
  }
}
