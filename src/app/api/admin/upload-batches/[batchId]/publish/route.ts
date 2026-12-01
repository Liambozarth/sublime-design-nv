import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";
import { slugify } from "@/lib/seo";

type Params = { params: { batchId: string } };

export const maxDuration = 90;

type PublishBody = {
  /** New Project title — required. Public. */
  projectTitle: string;
  /** Which asset in the batch is the Project cover (the lead photo). Required. */
  coverAssetId: string;
  /** Pre-fill Project fields (optional). */
  serviceSlug?: string | null;
  areaSlug?: string | null;
  location?: string | null;
  description?: string | null;
  /** Sprint 21.9 — admin-only labels. NEVER public. */
  internalTitle?: string | null;
  internalClient?: string | null;
  internalAddress?: string | null;
  /** Also flag the cover as the hero on /categories/<serviceSlug>. Default false. */
  setCategoryHero?: boolean;
  /** Publish all assets in the batch + the Project. Default true. */
  publish?: boolean;
};

/**
 * POST /api/admin/upload-batches/[batchId]/publish
 *   Batch-publish everything in one upload batch as a single new Project.
 *
 *   One call does all of:
 *     1. Create Project with the given title (unique slug)
 *     2. Link EVERY asset in the batch to the Project (ordered by upload
 *        order, cover asset first at position 0)
 *     3. Set Project.coverAssetId to the lead photo
 *     4. Mark every batch asset APPROVED + published
 *     5. Optionally pin the cover asset as the /categories hero
 *
 * Sprint 21.6.
 */
export async function POST(req: NextRequest, { params }: Params) {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();
  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { ok: false, error: "DATABASE_URL is not configured." },
      { status: 503 },
    );
  }

  const body = (await req.json().catch(() => ({}))) as PublishBody;
  const title = body.projectTitle?.trim();
  if (!title) {
    return NextResponse.json(
      { ok: false, error: "projectTitle is required." },
      { status: 400 },
    );
  }
  if (!body.coverAssetId) {
    return NextResponse.json(
      { ok: false, error: "coverAssetId is required." },
      { status: 400 },
    );
  }

  // Pull the batch's assets
  const batchAssets = await db.asset.findMany({
    where: { uploadBatchId: params.batchId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      primaryServiceSlug: true,
      areaSlug: true,
      location: true,
      title: true,
      alt: true,
      description: true,
      kind: true,
    },
  });

  if (batchAssets.length === 0) {
    return NextResponse.json(
      { ok: false, error: "No assets found for this batch." },
      { status: 404 },
    );
  }

  const cover = batchAssets.find((a) => a.id === body.coverAssetId);
  if (!cover) {
    return NextResponse.json(
      { ok: false, error: "coverAssetId is not in this batch." },
      { status: 400 },
    );
  }

  // Order photos: cover first, rest in upload order
  const orderedAssets = [cover, ...batchAssets.filter((a) => a.id !== cover.id)];

  // Pick inferred fields when none given
  const serviceSlug =
    body.serviceSlug !== undefined ? body.serviceSlug : cover.primaryServiceSlug;
  const areaSlug = body.areaSlug !== undefined ? body.areaSlug : cover.areaSlug;
  const location = body.location !== undefined ? body.location : cover.location;
  const description =
    body.description !== undefined ? body.description : cover.description;
  const publish = body.publish !== false;

  // Unique slug — append -2, -3 ... on collision
  async function uniqueSlug(base: string): Promise<string> {
    const normalized = slugify(base).slice(0, 80) || "project";
    let slug = normalized;
    let n = 2;
    while (await db.project.findUnique({ where: { slug } })) {
      slug = `${normalized}-${n}`;
      n += 1;
      if (n > 50) throw new Error("Could not generate a unique slug");
    }
    return slug;
  }

  const slug = await uniqueSlug(title);

  // Create everything in one transaction
  const project = await db.$transaction(async (tx) => {
    const created = await tx.project.create({
      data: {
        title,
        slug,
        serviceSlug: serviceSlug ?? null,
        areaSlug: areaSlug ?? null,
        location: location ?? null,
        description: description ?? null,
        coverAssetId: cover.id,
        status: publish ? "PUBLISHED" : "DRAFT",
        published: publish,
        // Sprint 21.9 — admin-only labels
        internalTitle: body.internalTitle?.trim() || null,
        internalClient: body.internalClient?.trim() || null,
        internalAddress: body.internalAddress?.trim() || null,
      },
      select: { id: true, slug: true, title: true },
    });

    // Link every asset — cover at position 0, rest 1..N
    for (let i = 0; i < orderedAssets.length; i += 1) {
      await tx.projectAsset.create({
        data: {
          projectId: created.id,
          assetId: orderedAssets[i].id,
          position: i,
        },
      });
    }

    // Mark every batch asset APPROVED + optionally publish.
    // Sprint 21.22: ALSO sync the Project's chosen serviceSlug + areaSlug
    // down to every asset's primaryServiceSlug + areaSlug. Without this,
    // each asset kept whatever the AI-analyze pass tagged it with (often
    // a nearby category like "feature-walls" for media walls), and the
    // public /categories/<serviceSlug> page couldn't find any of them.
    // Plus sync the location string the admin set on the Project so
    // orphan-grouping uses the right bucket.
    await tx.asset.updateMany({
      where: { uploadBatchId: params.batchId },
      data: {
        reviewStatus: "APPROVED",
        published: publish,
        ...(publish ? { publishedAt: new Date() } : {}),
        ...(serviceSlug ? { primaryServiceSlug: serviceSlug } : {}),
        ...(areaSlug ? { areaSlug } : {}),
        ...(location ? { location } : {}),
      },
    });

    // Also link the proper service AssetTag so the category query's
    // tag-based OR matches too (defense in depth).
    if (serviceSlug) {
      try {
        const serviceType = await tx.serviceType.upsert({
          where: { slug_tagType: { slug: serviceSlug, tagType: "SERVICE" } },
          update: {},
          create: { slug: serviceSlug, title: serviceSlug, tagType: "SERVICE" },
          select: { id: true },
        });
        // Attach the service tag to every batch asset, idempotently.
        for (const asset of orderedAssets) {
          await tx.assetTag.upsert({
            where: {
              assetId_serviceTypeId: {
                assetId: asset.id,
                serviceTypeId: serviceType.id,
              },
            },
            update: {},
            create: { assetId: asset.id, serviceTypeId: serviceType.id },
          });
        }
      } catch {
        // Tag sync is defense in depth — if it fails we still have
        // primaryServiceSlug set above, which the category query ORs on.
      }
    }

    // Category hero (optional)
    if (body.setCategoryHero && serviceSlug) {
      await tx.asset.updateMany({
        where: { categoryHeroSlug: serviceSlug, NOT: { id: cover.id } },
        data: { categoryHeroSlug: null },
      });
      await tx.asset.update({
        where: { id: cover.id },
        data: { categoryHeroSlug: serviceSlug },
      });
    }

    return created;
  });

  return NextResponse.json({
    ok: true,
    project: { id: project.id, slug: project.slug, title: project.title },
    assetCount: orderedAssets.length,
    coverAssetId: cover.id,
    published: publish,
  });
}
