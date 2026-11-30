import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";
import { findContext } from "@/content/contexts";
import { findArea } from "@/content/areas";
import {
  buildAssetTagDefinitions,
  isServiceTagSlug,
  normalizeContextTagSlugs,
  normalizeServiceTagSlugs,
} from "@/lib/serviceTags";
import { buildAssetAltText, validateServiceAssetMetadata } from "@/lib/serviceAssetMetadata";
import { renameAssetToCurated } from "@/lib/cloudinary.server";
import { buildSearchText } from "@/lib/assetSearch";
import { ensureAssetEmbedding } from "@/lib/embeddings";
import { findService } from "@/content/services";

const INBOX_PREFIX = "Sublime/Inbox/";

type Params = { params: { id: string } };

type ReviewFields = {
  title?: string;
  alt?: string;
  description?: string;
  primaryServiceSlug?: string;
  secondaryServiceSlugs?: string[];
  contextSlugs?: string[];
  serviceMetadata?: unknown;
  areaSlug?: string | null;
  location?: string | null;
  keywords?: string[];
  materials?: string[];
  finish?: string | null;
};

const VALID_FINISHES = new Set([
  "stain-grade",
  "paint-grade",
  "natural-clear",
  "matte",
  "satin",
  "gloss",
  "mixed",
]);

type ReviewBody = {
  action?: "approve" | "reject";
  fields?: ReviewFields;
  publish?: boolean;
  paintColorIds?: string[];
};

// POST /api/admin/assets/[id]/review
// Admin-guarded. Approve (apply edited suggestion fields + tags, publish) or reject.
export async function POST(request: NextRequest, { params }: Params) {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { ok: false, error: "DATABASE_URL is not configured." },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as ReviewBody;

  const existing = await db.asset.findUnique({
    where: { id: params.id },
    select: { id: true, kind: true, publicId: true, secureUrl: true },
  });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "Asset not found" }, { status: 404 });
  }

  // ── Reject: flip status, unpublish, clear publishedAt — touch nothing else ──
  if (body.action === "reject") {
    await db.asset.update({
      where: { id: params.id },
      data: { reviewStatus: "REJECTED", published: false, publishedAt: null },
    });
    return NextResponse.json({ ok: true, action: "reject" });
  }

  if (body.action !== "approve") {
    return NextResponse.json(
      { ok: false, error: "action must be 'approve' or 'reject'." },
      { status: 400 },
    );
  }

  // ── Approve: validate + apply edited fields ──
  const fields = body.fields ?? {};

  const title = fields.title?.trim();
  if (!title) {
    return NextResponse.json(
      { ok: false, error: "title is required to approve." },
      { status: 400 },
    );
  }

  const primaryServiceSlug = fields.primaryServiceSlug?.trim();
  if (!primaryServiceSlug || !isServiceTagSlug(primaryServiceSlug)) {
    return NextResponse.json(
      { ok: false, error: "A valid primary service is required." },
      { status: 400 },
    );
  }

  const metadataValidation = validateServiceAssetMetadata(
    primaryServiceSlug,
    fields.serviceMetadata,
  );
  if (!metadataValidation.ok) {
    return NextResponse.json(
      { ok: false, error: metadataValidation.errors.join(" ") },
      { status: 400 },
    );
  }

  const invalidContexts = (fields.contextSlugs ?? []).filter((slug) => !findContext(slug));
  if (invalidContexts.length > 0) {
    return NextResponse.json(
      { ok: false, error: `Invalid context slugs: ${invalidContexts.join(", ")}` },
      { status: 400 },
    );
  }

  const serviceSlugs = normalizeServiceTagSlugs([
    primaryServiceSlug,
    ...(fields.secondaryServiceSlugs ?? []),
  ]);
  const contextSlugs = normalizeContextTagSlugs(fields.contextSlugs);

  // areaSlug: explicit wins; null clears
  const areaSlug = fields.areaSlug?.trim() || null;
  // location label: explicit wins, else derive from area name
  const location =
    fields.location?.trim() ||
    (areaSlug ? findArea(areaSlug)?.name ?? null : null);

  const description = fields.description?.trim() || null;
  const alt =
    fields.alt?.trim() || buildAssetAltText({ title, location, primaryServiceSlug });
  const published = body.publish ?? true;

  // Normalize keywords: lowercase, dedupe, strip empty, cap at 15.
  const keywordsRaw = Array.isArray(fields.keywords)
    ? fields.keywords.map((k) => (typeof k === "string" ? k.trim().toLowerCase() : ""))
    : [];
  const keywords = Array.from(new Set(keywordsRaw.filter(Boolean))).slice(0, 15);

  // Normalize materials passed in from the edit screen (free text, trimmed, deduped).
  const materialsRaw = Array.isArray(fields.materials)
    ? fields.materials.map((m) => (typeof m === "string" ? m.trim() : ""))
    : [];
  const materials = Array.from(new Set(materialsRaw.filter(Boolean)));

  // Rebuild searchText from the final approved field values. Mirrors the migration's
  // backfill formula + adds keywords (which didn't exist pre-Sprint 18).
  const searchText = buildSearchText({
    title,
    description,
    location,
    primaryServiceSlug,
    areaSlug,
    materials,
    keywords,
  });

  const paintColorIds = Array.from(
    new Set((body.paintColorIds ?? []).map((id) => id.trim()).filter(Boolean)),
  );

  // Cloudinary tidy: move quick-upload Inbox assets into the curated folder. Non-fatal —
  // if the rename fails, approve still proceeds with the original publicId.
  let renamed: { publicId: string; secureUrl: string } | null = null;
  let renameWarning: string | null = null;
  if (existing.publicId?.startsWith(INBOX_PREFIX)) {
    try {
      renamed = await renameAssetToCurated({
        fromPublicId: existing.publicId,
        serviceSlug: primaryServiceSlug,
        descriptor: title,
        location,
        uniqueSuffix: existing.id,
      });
    } catch (error) {
      renameWarning = error instanceof Error ? error.message : "Cloudinary rename failed";
      console.warn("[assets/review]", renameWarning);
    }
  }

  try {
    const asset = await db.$transaction(async (tx) => {
      const tagDefinitions = buildAssetTagDefinitions({ serviceSlugs, contextSlugs });

      const tagRecords = await Promise.all(
        tagDefinitions.map((tag) =>
          tx.serviceType.upsert({
            where: { slug_tagType: { slug: tag.slug, tagType: tag.tagType } },
            update: { title: tag.title },
            create: { slug: tag.slug, title: tag.title, tagType: tag.tagType },
            select: { id: true },
          }),
        ),
      );

      // Replace existing tag rows with the reviewed set.
      await tx.assetTag.deleteMany({ where: { assetId: params.id } });

      // Link selected paint-color matches (dedupe on the unique constraint).
      for (const paintColorId of paintColorIds) {
        await tx.assetPaintColor.upsert({
          where: { assetId_paintColorId: { assetId: params.id, paintColorId } },
          update: {},
          create: { assetId: params.id, paintColorId },
        });
      }

      // Fetch existing publishedAt so we don't clobber the original "first published" timestamp
      // on re-approvals. Only set it when the row is newly becoming published.
      const existingRow = await tx.asset.findUnique({
        where: { id: params.id },
        select: { published: true, publishedAt: true },
      });
      const wasAlreadyPublished = existingRow?.published === true;
      const publishedAt = published
        ? wasAlreadyPublished
          ? existingRow?.publishedAt ?? new Date()
          : new Date()
        : null;

      // Finish: accept from the allowlist; explicit null clears it.
      const finishInput = fields.finish;
      const finish =
        finishInput === null
          ? null
          : typeof finishInput === "string" && VALID_FINISHES.has(finishInput.trim().toLowerCase())
            ? finishInput.trim().toLowerCase()
            : undefined; // undefined = leave field alone

      return tx.asset.update({
        where: { id: params.id },
        data: {
          title,
          alt,
          description,
          primaryServiceSlug,
          serviceMetadata: metadataValidation.data as Prisma.InputJsonValue,
          location,
          areaSlug,
          reviewStatus: "APPROVED",
          published,
          publishedAt,
          keywords,
          materials,
          searchText,
          ...(finish !== undefined ? { finish } : {}),
          ...(renamed ? { publicId: renamed.publicId, secureUrl: renamed.secureUrl } : {}),
          tags: {
            create: tagRecords.map((tag) => ({ serviceTypeId: tag.id })),
          },
        },
        select: { id: true, reviewStatus: true, published: true, title: true, publicId: true },
      });
    });

    // Best-effort: embed the approved asset for semantic search. Fetch the
    // current source hash first so unchanged text skips the OpenAI call.
    // Failure here never breaks approve — admin UI stays snappy; the
    // backfill endpoint picks up any gaps.
    let embeddingStatus: "updated" | "unchanged" | "failed" | "skipped" = "skipped";
    let embeddingError: string | null = null;
    if (process.env.OPENAI_API_KEY) {
      try {
        const current = await db.asset.findUnique({
          where: { id: params.id },
          select: { embeddingSourceHash: true },
        });
        const serviceLabel = primaryServiceSlug
          ? (findService(primaryServiceSlug)?.shortTitle ?? null)
          : null;
        const areaLabel = areaSlug ? (findArea(areaSlug)?.name ?? null) : null;
        const result = await ensureAssetEmbedding(
          db,
          params.id,
          {
            title,
            description,
            location,
            primaryServiceSlug,
            primaryServiceLabel: serviceLabel,
            areaSlug,
            areaLabel,
            materials,
            keywords,
            tags: serviceSlugs,
          },
          current?.embeddingSourceHash ?? null,
        );
        embeddingStatus = result.embedded ? "updated" : "unchanged";
      } catch (err) {
        embeddingStatus = "failed";
        embeddingError = err instanceof Error ? err.message : String(err);
        console.error("[assets/review] embedding failed:", embeddingError);
      }
    }

    return NextResponse.json({
      ok: true,
      action: "approve",
      asset,
      linkedColors: paintColorIds.length,
      embeddingStatus,
      ...(embeddingError ? { embeddingError } : {}),
      ...(renamed ? { renamed: true } : {}),
      ...(renameWarning ? { renameWarning } : {}),
    });
  } catch (error) {
    console.error(
      "[assets/review] approve failed:",
      error instanceof Error ? error.message : error,
    );
    return NextResponse.json(
      { ok: false, error: "Failed to approve asset." },
      { status: 500 },
    );
  }
}
