import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";

type Params = { params: { id: string } };

type Body = {
  /** "project" = set as Project.coverAssetId. "category" = set as /categories/[slug] hero. */
  kind: "project" | "category";
  /** Only for kind="project" — Project this asset belongs to. If omitted, uses the first linked Project. */
  projectId?: string;
  /** Only for kind="category" — service slug this asset will hero. Defaults to the asset's primaryServiceSlug. */
  serviceSlug?: string;
};

/**
 * POST /api/admin/assets/[id]/set-hero
 *   Marks an asset as the hero for a Project (via Project.coverAssetId)
 *   or for a category page (via Asset.categoryHeroSlug).
 *
 *   For kind="category", clears the flag on every other asset for that
 *   service so only one asset is the category hero at a time.
 *
 * Sprint 21.5.
 */
export async function POST(req: NextRequest, { params }: Params) {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();

  const body = (await req.json().catch(() => ({}))) as Body;
  if (body.kind !== "project" && body.kind !== "category") {
    return NextResponse.json(
      { ok: false, error: "kind must be 'project' or 'category'." },
      { status: 400 },
    );
  }

  const asset = await db.asset.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      primaryServiceSlug: true,
      projectLinks: {
        take: 5,
        select: { projectId: true },
      },
    },
  });
  if (!asset) {
    return NextResponse.json({ ok: false, error: "Asset not found" }, { status: 404 });
  }

  if (body.kind === "project") {
    const projectId =
      body.projectId ??
      asset.projectLinks[0]?.projectId ??
      null;
    if (!projectId) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "This asset is not linked to any project yet. Add it to a project first, then set the cover.",
        },
        { status: 400 },
      );
    }
    await db.project.update({
      where: { id: projectId },
      data: { coverAssetId: asset.id },
    });
    return NextResponse.json({ ok: true, kind: "project", projectId, assetId: asset.id });
  }

  // kind === "category"
  const serviceSlug = (body.serviceSlug ?? asset.primaryServiceSlug ?? "").trim();
  if (!serviceSlug) {
    return NextResponse.json(
      {
        ok: false,
        error: "Can't determine the service for this asset. Set a primary service first.",
      },
      { status: 400 },
    );
  }

  // Clear the flag on any other asset currently heroing this category,
  // then stamp it on this one. One hero per category.
  await db.$transaction(async (tx) => {
    await tx.asset.updateMany({
      where: { categoryHeroSlug: serviceSlug, NOT: { id: asset.id } },
      data: { categoryHeroSlug: null },
    });
    await tx.asset.update({
      where: { id: asset.id },
      data: { categoryHeroSlug: serviceSlug },
    });
  });

  return NextResponse.json({ ok: true, kind: "category", serviceSlug, assetId: asset.id });
}

/**
 * DELETE /api/admin/assets/[id]/set-hero
 *   Clears the category-hero flag on this asset. (Project cover clears
 *   itself when you pick a different one.)
 */
export async function DELETE(_req: NextRequest, { params }: Params) {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();

  await db.asset.update({
    where: { id: params.id },
    data: { categoryHeroSlug: null },
  });
  return NextResponse.json({ ok: true });
}
