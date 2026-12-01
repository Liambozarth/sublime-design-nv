import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";

type Params = { params: { batchId: string } };

/**
 * GET /api/admin/upload-batches/[batchId]
 *   Returns every asset in the batch with just what the Batch Publish
 *   page needs — thumbnails, titles, dimensions, current cover flag.
 *
 * Sprint 21.6.
 */
export async function GET(_req: NextRequest, { params }: Params) {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();
  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { ok: false, error: "DATABASE_URL is not configured." },
      { status: 503 },
    );
  }

  const assets = await db.asset.findMany({
    where: { uploadBatchId: params.batchId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      secureUrl: true,
      publicId: true,
      kind: true,
      title: true,
      alt: true,
      width: true,
      height: true,
      published: true,
      reviewStatus: true,
      primaryServiceSlug: true,
      areaSlug: true,
      location: true,
      createdAt: true,
      coverForProjects: { select: { id: true } },
    },
  });

  if (assets.length === 0) {
    return NextResponse.json(
      { ok: false, error: "No assets found for this batch." },
      { status: 404 },
    );
  }

  const linkedProjectIds = new Set<string>();
  for (const a of assets) {
    for (const p of a.coverForProjects) linkedProjectIds.add(p.id);
  }

  return NextResponse.json({
    ok: true,
    batchId: params.batchId,
    assetCount: assets.length,
    assets: assets.map((a) => ({
      id: a.id,
      secureUrl: a.secureUrl,
      publicId: a.publicId,
      kind: a.kind,
      title: a.title,
      alt: a.alt,
      width: a.width,
      height: a.height,
      published: a.published,
      reviewStatus: a.reviewStatus,
      primaryServiceSlug: a.primaryServiceSlug,
      areaSlug: a.areaSlug,
      location: a.location,
      createdAt: a.createdAt,
      isAnyProjectCover: a.coverForProjects.length > 0,
    })),
    inferredDefaults: {
      primaryServiceSlug: assets[0].primaryServiceSlug,
      areaSlug: assets[0].areaSlug,
      location: assets[0].location,
    },
  });
}
