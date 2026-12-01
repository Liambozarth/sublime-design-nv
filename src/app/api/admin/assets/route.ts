import { AssetKind, Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { findContext } from "@/content/contexts";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { findService } from "@/content/services";
import { db } from "@/lib/db";
import { buildCanonicalAssetFields, getAssetTagBuckets } from "@/lib/assetContract";
import {
  buildAssetTagDefinitions,
  isServiceTagSlug,
  normalizeContextTagSlugs,
  normalizeServiceTagSlugs,
} from "@/lib/serviceTags";
import { buildAssetAltText, validateServiceAssetMetadata } from "@/lib/serviceAssetMetadata";
import { nearestAreaSlug } from "@/lib/geo";
import { buildSearchText, parseAssetListParams } from "@/lib/assetSearch";
import { createEmbedding, semanticSearch } from "@/lib/embeddings";

type CreateAssetBody = {
  kind?: AssetKind;
  publicId?: string;
  imageUrl?: string;
  secureUrl?: string;
  width?: number;
  height?: number;
  duration?: number;
  format?: string;
  bytes?: number;
  alt?: string;
  title?: string;
  description?: string;
  location?: string;
  primaryServiceSlug?: string;
  serviceMetadata?: unknown;
  quickUpload?: boolean;
  gpsLat?: number | null;
  gpsLng?: number | null;
  areaSlug?: string | null;
  exifTakenAt?: string | null;
  published?: boolean;
  tagSlugs?: string[];
  contextSlugs?: string[];
  uploadBatchId?: string;
  materials?: string[];
  materialCategoryId?: string;
  assetManufacturerId?: string;
  assetSupplierId?: string;
  assetMaterialId?: string;
  materialSheen?: string;
};

const ASSET_SELECT = {
  id: true,
  kind: true,
  publicId: true,
  secureUrl: true,
  width: true,
  height: true,
  duration: true,
  format: true,
  bytes: true,
  title: true,
  description: true,
  location: true,
  primaryServiceSlug: true,
  serviceMetadata: true,
  alt: true,
  published: true,
  galleryFeature: true,
  isHero: true,
  uploadBatchId: true,
  createdAt: true,
  // Sprint 21.5
  categoryHeroSlug: true,
  projectLinks: {
    orderBy: {
      position: "asc",
    },
    select: {
      project: {
        select: {
          id: true,
          slug: true,
          title: true,
        },
      },
    },
  },
  tags: {
    include: {
      serviceType: {
        select: {
          slug: true,
          title: true,
          tagType: true,
        },
      },
    },
  },
} as const;

type AdminAssetRow = Prisma.AssetGetPayload<{ select: typeof ASSET_SELECT }>;

function getDbUnavailableResponse() {
  return NextResponse.json(
    { ok: false, error: "DATABASE_URL is not configured." },
    { status: 503 },
  );
}

function serializeAdminAsset(asset: AdminAssetRow) {
  const tags = asset.tags.map((tag) => ({
    slug: tag.serviceType.slug,
    title: tag.serviceType.title,
    tagType: tag.serviceType.tagType,
  }));
  const { serviceTags, contextTags, contextSlugs } = getAssetTagBuckets(tags);
  const linkedProject = asset.projectLinks[0]?.project ?? null;
  const canonical = buildCanonicalAssetFields({
    kind: asset.kind,
    publicId: asset.publicId,
    secureUrl: asset.secureUrl,
    format: asset.format,
    width: asset.width,
    height: asset.height,
    published: asset.published,
    projectId: linkedProject?.id ?? null,
    projectSlug: linkedProject?.slug ?? null,
    projectTitle: linkedProject?.title ?? null,
  });

  return {
    id: asset.id,
    slug: canonical.slug,
    kind: asset.kind,
    publicId: canonical.publicId,
    imageUrl: canonical.imageUrl,
    thumbnailUrl: canonical.thumbnailUrl,
    secureUrl: canonical.imageUrl,
    resourceType: canonical.resourceType,
    width: canonical.width,
    height: canonical.height,
    duration: asset.duration,
    format: canonical.format,
    bytes: asset.bytes,
    title: asset.title,
    description: asset.description,
    location: asset.location,
    primaryServiceSlug: asset.primaryServiceSlug,
    primaryServiceLabel: asset.primaryServiceSlug
      ? (findService(asset.primaryServiceSlug)?.shortTitle ?? asset.primaryServiceSlug)
      : null,
    serviceMetadata:
      asset.serviceMetadata && typeof asset.serviceMetadata === "object"
        ? (asset.serviceMetadata as Record<string, unknown>)
        : null,
    alt: asset.alt,
    published: asset.published,
    galleryFeature: asset.galleryFeature,
    isHero: asset.isHero,
    createdAt: asset.createdAt,
    uploadBatchId: asset.uploadBatchId,
    projectId: canonical.projectId,
    projectSlug: canonical.projectSlug,
    renderable: canonical.renderable,
    diagnosis: canonical.diagnosis,
    tags,
    serviceTags,
    contextTags,
    contextSlugs,
  };
}

export async function GET(request: NextRequest) {
  if (!(await requireAdminApiSession())) {
    return unauthorizedResponse();
  }

  if (!process.env.DATABASE_URL) {
    return getDbUnavailableResponse();
  }

  const filter = parseAssetListParams(request.nextUrl.searchParams);

  // Build the composed WHERE clause. All filters AND together.
  const where: Prisma.AssetWhereInput = {};
  const and: Prisma.AssetWhereInput[] = [];

  if (filter.kind === "IMAGE" || filter.kind === "VIDEO") {
    and.push({ kind: filter.kind });
  }

  if (filter.published === "true") {
    and.push({ published: true });
  } else if (filter.published === "false") {
    and.push({ published: false });
  }

  if (filter.review && filter.review !== "all") {
    and.push({ reviewStatus: filter.review });
  }

  if (filter.orphans) {
    and.push({ projectLinks: { none: {} } });
  }

  if (filter.area) {
    and.push({ areaSlug: filter.area });
  }

  // Service filter: match primaryServiceSlug OR any AssetTag for the service
  if (filter.service) {
    and.push({
      OR: [
        { primaryServiceSlug: filter.service },
        { tags: { some: { serviceType: { slug: filter.service, tagType: "SERVICE" } } } },
      ],
    });
  }

  // Context filter: match AssetTag for context slug
  if (filter.context) {
    and.push({
      tags: { some: { serviceType: { slug: filter.context, tagType: "CONTEXT" } } },
    });
  }

  // Material filter: match denormalized materials[] OR assetMaterial.name (case-insensitive)
  if (filter.material) {
    and.push({
      OR: [
        { materials: { has: filter.material } },
        { assetMaterial: { name: { contains: filter.material, mode: "insensitive" } } },
      ],
    });
  }

  // Color filter: match any linked paint color by name (case-insensitive)
  if (filter.color) {
    and.push({
      paintColors: { some: { paintColor: { name: { contains: filter.color, mode: "insensitive" } } } },
    });
  }

  // Free-text search. Preferred path: semantic (OpenAI embedding + pgvector
  // HNSW). If OPENAI_API_KEY is missing OR the embedding call fails OR no
  // embedded assets match, fall back to pg_trgm `searchText` contains +
  // keyword contains + title ILIKE.
  let searchMode: "semantic" | "fallback" | "none" = "none";
  let semanticOrderIds: string[] = [];
  if (filter.q) {
    const q = filter.q;
    let semanticHits: string[] = [];
    if (process.env.OPENAI_API_KEY) {
      try {
        const vec = await createEmbedding(q);
        const hits = await semanticSearch(db, vec, {
          limit: (filter.limit ?? 48) + 10,
          publishedOnly: false,
          maxDistance: 0.85,
        });
        semanticHits = hits.map((h) => h.id);
      } catch (error) {
        console.error(
          "[admin/assets] semantic search failed, falling back:",
          error instanceof Error ? error.message : error,
        );
      }
    }

    if (semanticHits.length > 0) {
      searchMode = "semantic";
      semanticOrderIds = semanticHits;
      and.push({ id: { in: semanticHits } });
    } else {
      searchMode = "fallback";
      and.push({
        OR: [
          { searchText: { contains: q.toLowerCase(), mode: "insensitive" } },
          { title: { contains: q, mode: "insensitive" } },
          { keywords: { has: q.toLowerCase() } },
        ],
      });
    }
  }

  if (and.length > 0) {
    where.AND = and;
  }

  const limit = filter.limit ?? 48;

  // Keyset pagination via id cursor. We order by (publishedAt DESC NULLS LAST, id DESC)
  // for stable pagination. When a cursor is present, we fetch starting at that id.
  const orderBy: Prisma.AssetOrderByWithRelationInput[] = [
    { publishedAt: { sort: "desc", nulls: "last" } },
    { id: "desc" },
  ];

  const cursorArgs: Pick<Prisma.AssetFindManyArgs, "cursor" | "skip"> = filter.cursor
    ? { cursor: { id: filter.cursor }, skip: 1 }
    : {};

  const [rows, totalMatching] = await Promise.all([
    db.asset.findMany({
      select: ASSET_SELECT,
      where,
      orderBy,
      take: limit + 1, // fetch one extra to know if there's a next page
      ...cursorArgs,
    }),
    db.asset.count({ where }),
  ]);

  let hasMore = rows.length > limit;
  let items = hasMore ? rows.slice(0, limit) : rows;

  // If semantic search ran, replace the publishedAt ordering with the
  // semantic ranking (ids ordered by distance ascending). The DB ORDER BY
  // doesn't know about similarity; we reorder in-memory from `semanticOrderIds`.
  if (searchMode === "semantic" && semanticOrderIds.length > 0) {
    const byId = new Map(rows.map((r) => [r.id, r]));
    const ordered = semanticOrderIds
      .map((id) => byId.get(id))
      .filter(Boolean) as typeof rows;
    hasMore = ordered.length > limit;
    items = hasMore ? ordered.slice(0, limit) : ordered;
  }

  const nextCursor = hasMore ? items[items.length - 1].id : null;

  const serialized = items.map(serializeAdminAsset);

  return NextResponse.json({
    ok: true,
    // Keep `assets` key for backwards-compat with the existing AssetTable fetch.
    assets: serialized,
    items: serialized,
    nextCursor,
    totalMatching,
    appliedFilter: filter,
    searchMode,
  });
}

export async function POST(request: NextRequest) {
  if (!(await requireAdminApiSession())) {
    return unauthorizedResponse();
  }

  if (!process.env.DATABASE_URL) {
    return getDbUnavailableResponse();
  }

  const body = (await request.json().catch(() => ({}))) as CreateAssetBody;

  const imageUrl = body.imageUrl?.trim() || body.secureUrl?.trim();

  if (!body.publicId || !imageUrl) {
    return NextResponse.json(
      { ok: false, error: "publicId and imageUrl are required." },
      { status: 400 },
    );
  }

  if (body.kind !== AssetKind.IMAGE && body.kind !== AssetKind.VIDEO) {
    return NextResponse.json(
      { ok: false, error: "kind must be IMAGE or VIDEO." },
      { status: 400 },
    );
  }

  const kind: AssetKind = body.kind;
  const publicId = body.publicId;
  const secureUrl = imageUrl;

  const title = body.title?.trim();
  if (!title) {
    return NextResponse.json(
      { ok: false, error: "title is required." },
      { status: 400 },
    );
  }

  const isQuickUpload = body.quickUpload === true;

  const requestedPrimary = body.primaryServiceSlug?.trim()
    ? body.primaryServiceSlug.trim()
    : normalizeServiceTagSlugs(body.tagSlugs)[0];

  // Quick-upload mode (AI tags, review later): allow a null/unknown primary service and
  // skip metadata validation — the approve step in /admin/review enforces both. New rows
  // default to reviewStatus PENDING and land in the review queue.
  let primaryServiceSlug: string | null = requestedPrimary ?? null;
  let metadataValue: Prisma.InputJsonValue = {};

  if (isQuickUpload) {
    if (primaryServiceSlug && !isServiceTagSlug(primaryServiceSlug)) {
      primaryServiceSlug = null;
    }
  } else {
    if (!primaryServiceSlug || !isServiceTagSlug(primaryServiceSlug)) {
      return NextResponse.json(
        { ok: false, error: "A valid primary service is required." },
        { status: 400 },
      );
    }

    const metadataValidation = validateServiceAssetMetadata(
      primaryServiceSlug,
      body.serviceMetadata,
    );
    if (!metadataValidation.ok) {
      return NextResponse.json(
        { ok: false, error: metadataValidation.errors.join(" ") },
        { status: 400 },
      );
    }
    metadataValue = metadataValidation.data as Prisma.InputJsonValue;
  }

  const serviceSlugs = normalizeServiceTagSlugs(
    body.tagSlugs?.length
      ? body.tagSlugs
      : primaryServiceSlug
        ? [primaryServiceSlug]
        : [],
  );
  const contextSlugs = normalizeContextTagSlugs(body.contextSlugs);

  const invalidContexts = (body.contextSlugs ?? []).filter((slug) => !findContext(slug));
  if (invalidContexts.length > 0) {
    return NextResponse.json(
      { ok: false, error: `Invalid context slugs: ${invalidContexts.join(", ")}` },
      { status: 400 },
    );
  }

  const description = body.description?.trim() || null;
  const location = body.location?.trim() || null;
  const alt =
    body.alt?.trim() ||
    (primaryServiceSlug
      ? buildAssetAltText({ title, location, primaryServiceSlug })
      : title);
  const uploadBatchId = body.uploadBatchId?.trim() || null;

  // ── GPS / EXIF (INTERNAL ONLY — never returned by public APIs or rendered publicly) ──
  // Validate lat/lng ranges; ignore (null out) anything out of bounds rather than failing.
  const gpsLat =
    typeof body.gpsLat === "number" && Number.isFinite(body.gpsLat) &&
    body.gpsLat >= -90 && body.gpsLat <= 90
      ? body.gpsLat
      : null;
  const gpsLng =
    typeof body.gpsLng === "number" && Number.isFinite(body.gpsLng) &&
    body.gpsLng >= -180 && body.gpsLng <= 180
      ? body.gpsLng
      : null;
  const hasGps = gpsLat !== null && gpsLng !== null;

  // Capture date: accept a parseable date that is not in the future and not absurdly old.
  let exifTakenAt: Date | null = null;
  if (body.exifTakenAt) {
    const parsed = new Date(body.exifTakenAt);
    const year = parsed.getFullYear();
    if (!Number.isNaN(parsed.getTime()) && parsed.getTime() <= Date.now() && year >= 1990) {
      exifTakenAt = parsed;
    }
  }

  // areaSlug: an explicit value from the request wins; otherwise derive from GPS.
  const explicitAreaSlug = body.areaSlug?.trim() || null;
  const areaSlug = explicitAreaSlug ?? (hasGps ? nearestAreaSlug(gpsLat, gpsLng) : null);

  try {
    const asset = await db.$transaction(async (tx) => {
      const tagDefinitions = buildAssetTagDefinitions({
        serviceSlugs,
        contextSlugs,
      });

      const tagRecords = await Promise.all(
        tagDefinitions.map((tag) =>
          tx.serviceType.upsert({
            where: {
              slug_tagType: {
                slug: tag.slug,
                tagType: tag.tagType,
              },
            },
            update: { title: tag.title },
            create: {
              slug: tag.slug,
              title: tag.title,
              tagType: tag.tagType,
            },
            select: {
              id: true,
            },
          }),
        ),
      );

      const willPublish = isQuickUpload ? false : Boolean(body.published);
      const materialsList = Array.isArray(body.materials) ? body.materials : [];
      const searchText = buildSearchText({
        title,
        description,
        location,
        primaryServiceSlug,
        areaSlug,
        materials: materialsList,
        keywords: [],
      });

      return tx.asset.create({
        data: {
          kind,
          publicId,
          secureUrl,
          width: body.width,
          height: body.height,
          duration: body.duration,
          format: body.format,
          bytes: body.bytes,
          title,
          description,
          location,
          primaryServiceSlug,
          serviceMetadata: metadataValue,
          alt: alt || null,
          uploadBatchId,
          gpsLat,
          gpsLng,
          areaSlug,
          exifTakenAt,
          // Curated uploads are pre-approved; quick (AI) uploads await review.
          reviewStatus: isQuickUpload ? "PENDING" : "APPROVED",
          published: willPublish,
          publishedAt: willPublish ? new Date() : null,
          searchText,
          materials: materialsList,
          materialCategoryId: body.materialCategoryId || null,
          assetManufacturerId: body.assetManufacturerId || null,
          assetSupplierId: body.assetSupplierId || null,
          assetMaterialId: body.assetMaterialId || null,
          materialSheen: body.materialSheen || null,
          tags: {
            create: tagRecords.map((tag) => ({
              serviceTypeId: tag.id,
            })),
          },
        },
        select: ASSET_SELECT,
      });
    });

    return NextResponse.json({ ok: true, asset: serializeAdminAsset(asset) }, { status: 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { ok: false, error: "Asset with this publicId already exists." },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { ok: false, error: "Failed to create asset." },
      { status: 500 },
    );
  }
}
