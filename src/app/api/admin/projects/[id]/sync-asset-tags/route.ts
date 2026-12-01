import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";

type Params = { params: { id: string } };

/**
 * POST /api/admin/projects/[id]/sync-asset-tags
 *   One-shot fix for existing projects whose linked assets have a
 *   primaryServiceSlug that doesn't match the Project's serviceSlug.
 *   Rewrites every linked asset's primaryServiceSlug + areaSlug +
 *   location to match the Project, and ensures the service AssetTag
 *   is attached so the public /categories/<service> page can find them.
 *
 * Sprint 21.22.
 */
export async function POST(_req: NextRequest, { params }: Params) {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();
  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { ok: false, error: "DATABASE_URL is not configured." },
      { status: 503 },
    );
  }

  const project = await db.project.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      serviceSlug: true,
      areaSlug: true,
      location: true,
      assets: { select: { assetId: true } },
    },
  });
  if (!project) {
    return NextResponse.json({ ok: false, error: "Project not found" }, { status: 404 });
  }

  const assetIds = project.assets.map((a) => a.assetId);
  if (assetIds.length === 0) {
    return NextResponse.json({ ok: true, updated: 0 });
  }

  await db.$transaction(async (tx) => {
    // Sync the scalar fields
    await tx.asset.updateMany({
      where: { id: { in: assetIds } },
      data: {
        ...(project.serviceSlug ? { primaryServiceSlug: project.serviceSlug } : {}),
        ...(project.areaSlug ? { areaSlug: project.areaSlug } : {}),
        ...(project.location ? { location: project.location } : {}),
      },
    });

    // Attach the service tag if applicable
    if (project.serviceSlug) {
      try {
        const serviceType = await tx.serviceType.upsert({
          where: {
            slug_tagType: { slug: project.serviceSlug, tagType: "SERVICE" },
          },
          update: {},
          create: {
            slug: project.serviceSlug,
            title: project.serviceSlug,
            tagType: "SERVICE",
          },
          select: { id: true },
        });
        for (const assetId of assetIds) {
          await tx.assetTag.upsert({
            where: {
              assetId_serviceTypeId: { assetId, serviceTypeId: serviceType.id },
            },
            update: {},
            create: { assetId, serviceTypeId: serviceType.id },
          });
        }
      } catch {
        // tag attachment is best-effort
      }
    }
  });

  return NextResponse.json({
    ok: true,
    updated: assetIds.length,
    syncedServiceSlug: project.serviceSlug,
    syncedAreaSlug: project.areaSlug,
    syncedLocation: project.location,
  });
}
