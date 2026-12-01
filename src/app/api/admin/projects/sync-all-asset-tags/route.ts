import { NextResponse } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";

export const maxDuration = 120;

/**
 * POST /api/admin/projects/sync-all-asset-tags
 *   Bulk one-shot repair for every Project. For each Project:
 *     - Writes its serviceSlug/areaSlug/location down onto every linked
 *       asset (so /categories/<service> can find them).
 *     - Attaches the matching service AssetTag to each linked asset
 *       (defense in depth — the category query ORs on either).
 *
 *   Returns per-project counts so admin UI can summarize what moved.
 *
 * Sprint 21.23.
 */
export async function POST() {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();
  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { ok: false, error: "DATABASE_URL is not configured." },
      { status: 503 },
    );
  }

  // Pull every project + its linked asset ids. Skip ones with no assets or
  // no serviceSlug — nothing to sync.
  const projects = await db.project.findMany({
    orderBy: [{ updatedAt: "desc" }],
    select: {
      id: true,
      title: true,
      slug: true,
      serviceSlug: true,
      areaSlug: true,
      location: true,
      assets: { select: { assetId: true } },
    },
  });

  // Prefetch all serviceType rows once so we don't upsert N times per slug.
  const uniqueServiceSlugs = Array.from(
    new Set(
      projects
        .map((p) => p.serviceSlug)
        .filter((s): s is string => Boolean(s)),
    ),
  );
  const serviceTypeByServiceSlug = new Map<string, string>();
  for (const slug of uniqueServiceSlugs) {
    const st = await db.serviceType.upsert({
      where: { slug_tagType: { slug, tagType: "SERVICE" } },
      update: {},
      create: { slug, title: slug, tagType: "SERVICE" },
      select: { id: true },
    });
    serviceTypeByServiceSlug.set(slug, st.id);
  }

  const results: Array<{
    projectId: string;
    title: string;
    slug: string;
    serviceSlug: string | null;
    assetsUpdated: number;
    skipped?: string;
  }> = [];

  let totalAssetsUpdated = 0;
  let totalProjectsUpdated = 0;

  for (const project of projects) {
    const assetIds = project.assets.map((a) => a.assetId);
    if (assetIds.length === 0) {
      results.push({
        projectId: project.id,
        title: project.title,
        slug: project.slug,
        serviceSlug: project.serviceSlug,
        assetsUpdated: 0,
        skipped: "no linked assets",
      });
      continue;
    }

    try {
      await db.$transaction(async (tx) => {
        await tx.asset.updateMany({
          where: { id: { in: assetIds } },
          data: {
            ...(project.serviceSlug
              ? { primaryServiceSlug: project.serviceSlug }
              : {}),
            ...(project.areaSlug ? { areaSlug: project.areaSlug } : {}),
            ...(project.location ? { location: project.location } : {}),
          },
        });

        if (project.serviceSlug) {
          const serviceTypeId = serviceTypeByServiceSlug.get(
            project.serviceSlug,
          );
          if (serviceTypeId) {
            for (const assetId of assetIds) {
              await tx.assetTag.upsert({
                where: {
                  assetId_serviceTypeId: { assetId, serviceTypeId },
                },
                update: {},
                create: { assetId, serviceTypeId },
              });
            }
          }
        }
      });

      results.push({
        projectId: project.id,
        title: project.title,
        slug: project.slug,
        serviceSlug: project.serviceSlug,
        assetsUpdated: assetIds.length,
      });
      totalAssetsUpdated += assetIds.length;
      totalProjectsUpdated += 1;
    } catch (err) {
      results.push({
        projectId: project.id,
        title: project.title,
        slug: project.slug,
        serviceSlug: project.serviceSlug,
        assetsUpdated: 0,
        skipped: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return NextResponse.json({
    ok: true,
    totalProjectsScanned: projects.length,
    totalProjectsUpdated,
    totalAssetsUpdated,
    results,
  });
}
