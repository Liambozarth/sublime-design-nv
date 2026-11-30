import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

/**
 * "By Job" view for the public gallery. Returns published photos grouped
 * by Project, with a hero image + small thumbnail strip for each job.
 *
 * Any Project with 2+ published image assets is a "job card". Single-photo
 * projects stay in the flat /api/portfolio-grid feed only.
 *
 * Query params:
 *   limit     — default 24 projects, max 50
 *   cursor    — keyset pagination (project id)
 *   service   — filter by Project.serviceSlug OR Asset.primaryServiceSlug
 *   area      — filter by Project.areaSlug OR Asset.areaSlug
 *   material  — filter by Asset.materials
 *   finish    — filter by Asset.finish
 *   color     — "brand:code"
 *
 * Sprint 21.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const limitRaw = parseInt(searchParams.get("limit") ?? "24", 10);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 50) : 24;
  const cursor = searchParams.get("cursor")?.trim() || null;

  const service = searchParams.get("service")?.trim() || null;
  const area = searchParams.get("area")?.trim() || null;
  const material = searchParams.get("material")?.trim() || null;
  const finish = searchParams.get("finish")?.trim() || null;
  const color = searchParams.get("color")?.trim() || null;

  // Build the asset-level WHERE so each project's photo list is the
  // SAME set the admin would see filtering the flat gallery.
  const assetWhere: Prisma.AssetWhereInput = { published: true, kind: "IMAGE" };
  const assetAnds: Prisma.AssetWhereInput[] = [];
  if (service) {
    assetAnds.push({
      OR: [
        { primaryServiceSlug: service },
        { tags: { some: { serviceType: { slug: service, tagType: "SERVICE" } } } },
      ],
    });
  }
  if (area) assetAnds.push({ areaSlug: area });
  if (material) {
    assetAnds.push({
      OR: [
        { materials: { has: material } },
        { assetMaterial: { name: { contains: material, mode: "insensitive" } } },
      ],
    });
  }
  if (finish) assetAnds.push({ finish });
  if (color) {
    const [brand, code] = color.split(":");
    if (brand && code) {
      assetAnds.push({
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
  if (assetAnds.length) assetWhere.AND = assetAnds;

  // Only pull projects whose set of filtered published image assets is >= 2.
  // Prisma can't express "join + aggregate + having" in one findMany call,
  // so we query projects that have any matching asset and filter the
  // result by size in-memory. For the catalogue sizes SDNV runs at
  // (hundreds, not millions), this is fine and keeps the query simple.
  const cursorArgs: Pick<Prisma.ProjectFindManyArgs, "cursor" | "skip"> = cursor
    ? { cursor: { id: cursor }, skip: 1 }
    : {};

  const projects = await db.project.findMany({
    where: {
      published: true,
      assets: {
        some: { asset: assetWhere },
      },
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...cursorArgs,
    select: {
      id: true,
      slug: true,
      title: true,
      serviceSlug: true,
      areaSlug: true,
      location: true,
      coverAssetId: true,
      assets: {
        where: { asset: assetWhere },
        orderBy: [{ position: "asc" }, { assetId: "asc" }],
        select: {
          asset: {
            select: {
              id: true,
              publicId: true,
              secureUrl: true,
              alt: true,
              title: true,
              description: true,
              kind: true,
              width: true,
              height: true,
              primaryServiceSlug: true,
              areaSlug: true,
              finish: true,
            },
          },
        },
      },
    },
  });

  const hasMore = projects.length > limit;
  const page = (hasMore ? projects.slice(0, limit) : projects).filter(
    (p) => p.assets.length >= 2,
  );
  const nextCursor = hasMore ? projects[limit - 1].id : null;

  const items = page.map((p) => {
    const photos = p.assets.map((a) => a.asset).filter((a) => a.kind === "IMAGE");
    // Hero: coverAsset if it matches the filtered set, otherwise first photo
    const hero =
      photos.find((a) => a.id === p.coverAssetId) ?? photos[0];
    return {
      id: p.id,
      slug: p.slug,
      title: p.title,
      serviceSlug: p.serviceSlug ?? photos[0]?.primaryServiceSlug ?? null,
      areaSlug: p.areaSlug ?? photos[0]?.areaSlug ?? null,
      location: p.location,
      photoCount: photos.length,
      hero: hero
        ? {
            id: hero.id,
            publicId: hero.publicId,
            secureUrl: hero.secureUrl,
            alt: hero.alt,
            title: hero.title,
            width: hero.width,
            height: hero.height,
          }
        : null,
      photos: photos.map((a) => ({
        id: a.id,
        publicId: a.publicId,
        secureUrl: a.secureUrl,
        alt: a.alt,
        title: a.title,
        description: a.description,
        kind: a.kind,
        width: a.width,
        height: a.height,
        service: a.primaryServiceSlug,
        area: a.areaSlug,
      })),
    };
  });

  return NextResponse.json({ ok: true, items, nextCursor });
}
