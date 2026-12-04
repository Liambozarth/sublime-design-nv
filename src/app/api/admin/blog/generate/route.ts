import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  generateBlogPostContent,
  pickClusterAssets,
  uniqueBlogSlug,
  type BlogPromptKey,
} from "@/lib/blog/generate";

// GPT-4o + persistence + asset linking can take a while under cold starts.
export const maxDuration = 90;

type GenerateBody = {
  promptKey?: BlogPromptKey;
  serviceSlug?: string | null;
  areaSlug?: string | null;
  projectId?: string | null;
  maxAssets?: number;
};

/**
 * POST /api/admin/blog/generate
 *   Creates a DRAFT blog post from a cluster of assets. Uses GPT-4o via
 *   src/lib/blog/generate.ts.
 *
 *   Body:
 *     promptKey   "service-area" | "service-roundup" | "area-portfolio" | "project-spotlight"
 *     serviceSlug optional
 *     areaSlug    optional
 *     projectId   optional (used for project-spotlight)
 *     maxAssets   1-15, default 10
 *
 *   Returns the created BlogPost + stats about tokens used.
 *
 * Sprint 20.
 */
export async function POST(req: NextRequest) {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { ok: false, error: "DATABASE_URL is not configured." },
      { status: 503 },
    );
  }
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json(
      { ok: false, error: "OPENAI_API_KEY is not set." },
      { status: 503 },
    );
  }

  const body = (await req.json().catch(() => ({}))) as GenerateBody;
  const promptKey = body.promptKey ?? "service-area";
  const validPromptKeys: BlogPromptKey[] = [
    "service-area",
    "service-roundup",
    "area-portfolio",
    "project-spotlight",
  ];
  if (!validPromptKeys.includes(promptKey)) {
    return NextResponse.json(
      { ok: false, error: `promptKey must be one of: ${validPromptKeys.join(", ")}` },
      { status: 400 },
    );
  }

  const maxAssets = Math.min(Math.max(body.maxAssets ?? 10, 1), 15);

  // Pick the asset cluster
  const assets = await pickClusterAssets(db, {
    serviceSlug: body.serviceSlug ?? null,
    areaSlug: body.areaSlug ?? null,
    projectId: body.projectId ?? null,
    max: maxAssets,
  });

  if (assets.length === 0) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "No published image assets matched the filter. Publish some photos first or loosen the filter.",
      },
      { status: 400 },
    );
  }

  // If project-spotlight, resolve project title for the prompt
  let projectTitle: string | null = null;
  if (promptKey === "project-spotlight" && body.projectId) {
    const project = await db.project.findUnique({
      where: { id: body.projectId },
      select: { title: true },
    });
    projectTitle = project?.title ?? null;
  }

  let generated;
  try {
    generated = await generateBlogPostContent({
      promptKey,
      assets,
      serviceSlug: body.serviceSlug ?? null,
      areaSlug: body.areaSlug ?? null,
      projectTitle,
    });
  } catch (err) {
    console.error(
      "[admin/blog/generate] generation failed:",
      err instanceof Error ? err.message : err,
    );
    return NextResponse.json(
      {
        ok: false,
        error: "Generation failed",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 502 },
    );
  }

  // Dedupe slug in BlogPost before insert
  const uniqueSlug = await uniqueBlogSlug(db, generated.slug);

  // Persist the draft with linked assets in one transaction
  const post = await db.$transaction(async (tx) => {
    const created = await tx.blogPost.create({
      data: {
        slug: uniqueSlug,
        title: generated.title,
        excerpt: generated.excerpt || null,
        bodyMarkdown: generated.bodyMarkdown,
        // Sprint 21.38 — AI drafts enter PENDING_REVIEW so Tyler
        // approves before they go live. Human-started drafts stay DRAFT.
        status: "PENDING_REVIEW",
        serviceSlug: body.serviceSlug ?? null,
        areaSlug: body.areaSlug ?? null,
        featuredAssetId: generated.featuredAssetId,
        seoTitle: generated.seoTitle,
        seoDescription: generated.seoDescription,
        aiModel: generated.model,
        aiPromptKey: promptKey,
        aiTokensIn: generated.tokensIn,
        aiTokensOut: generated.tokensOut,
        aiGeneratedAt: new Date(),
      },
      select: {
        id: true,
        slug: true,
        title: true,
        status: true,
      },
    });

    // Link assets with positions matching the AI-returned order
    if (generated.orderedAssetIds.length > 0) {
      await Promise.all(
        generated.orderedAssetIds.map((assetId, idx) =>
          tx.blogPostAsset.create({
            data: {
              blogPostId: created.id,
              assetId,
              position: idx,
            },
          }),
        ),
      );
    }

    return created;
  });

  return NextResponse.json({
    ok: true,
    post,
    stats: {
      assetsUsed: generated.orderedAssetIds.length,
      candidatePool: assets.length,
      tokensIn: generated.tokensIn,
      tokensOut: generated.tokensOut,
      model: generated.model,
    },
  });
}
