import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACTIVE_SERVICES } from "@/content/services";
import { ADMIN_AREA_CHOICES } from "@/content/areas";

type Params = { params: { batchId: string } };

export const maxDuration = 60;

/**
 * POST /api/admin/upload-batches/[batchId]/suggest-cover
 *   Asks GPT-4o-mini to pick the best photo in the batch as the cover
 *   image, from a strictly-bounded list of asset IDs. Returns { assetId,
 *   reason } or null if the batch is empty.
 *
 *   Uses gpt-4o-mini vision with all images attached (low detail) — about
 *   $0.005 per batch of 10 photos. The model gets the asset IDs as part
 *   of the prompt and is required to return one of them.
 *
 * Sprint 21.6.
 */
export async function POST(_req: NextRequest, { params }: Params) {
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

  // Pull the batch's media — both images AND videos (video is sent as its
  // Cloudinary poster frame). Cap at 15 so the call stays bounded.
  const assets = await db.asset.findMany({
    where: {
      uploadBatchId: params.batchId,
    },
    orderBy: { createdAt: "asc" },
    take: 15,
    select: {
      id: true,
      secureUrl: true,
      publicId: true,
      alt: true,
      title: true,
      kind: true,
    },
  });

  if (assets.length === 0) {
    return NextResponse.json({ ok: true, suggestion: null });
  }

  if (assets.length === 1) {
    return NextResponse.json({
      ok: true,
      suggestion: { assetId: assets[0].id, reason: "Only one photo in this batch." },
    });
  }

  // Compact each image for the vision call — the model doesn't need full
  // resolution to compare composition, lighting, and cleanliness.
  // For videos, swap /video/upload/ for /image/upload/ to get the first-
  // frame poster as a JPG, which Cloudinary generates on demand.
  const payloadAssets = assets.map((a) => {
    let url = a.secureUrl;
    if (url.includes("/video/upload/")) {
      // Video → poster frame
      url = url
        .replace("/video/upload/", "/image/upload/c_limit,w_768,q_auto,f_auto/")
        .replace(/\.(mp4|mov|webm|m4v)$/i, ".jpg");
    } else if (url.includes("/image/upload/")) {
      url = url.replace(
        "/image/upload/",
        "/image/upload/c_limit,w_768,q_auto,f_auto/",
      );
    }
    return { id: a.id, url, kind: a.kind };
  });

  const videoCount = payloadAssets.filter((a) => a.kind === "VIDEO").length;

  // Sprint 21.21: the AI call now ALSO drafts the title, service, and
  // area so one click fills every field on the Batch Publish form.
  const validServices = ACTIVE_SERVICES.map((s) => s.slug).join(", ");
  const validAreas = ADMIN_AREA_CHOICES.map((a) => a.slug).join(", ");

  const prompt = `You are the portfolio editor for Sublime Design NV, a custom-carpentry contractor in Las Vegas, Nevada.

A new batch of ${assets.length} ${videoCount > 0 ? `media items (${assets.length - videoCount} photos + ${videoCount} video poster frames)` : "photos"} just uploaded. Your job: do everything needed to publish them as ONE project card on the public portfolio.${videoCount > 0 ? " VIDEOS are shown as their first-frame poster — pick a video as cover only when that first frame beats every photo." : ""}

Produce 4 things in one go:

(1) COVER PHOTO — the single best "lead" shot
    Judge by:
    - Is the finished work the clear subject? (reject empty-room, bare-drywall, in-progress, tool-pile shots)
    - Composition: centered, uncluttered, clean background, flattering angle
    - Lighting: bright + even, not blown out, not shadow
    - Zoom level: whole feature visible AND craft readable
    - Status: prefer FINISHED + STYLED over mid-install

(2) PROJECT TITLE — 4-9 words, title case
    Rules:
    - Name the type of work + the location/area
    - Weave in one standout material or finish you can see in the photos (White Oak, Walnut, Stain Grade, Glass, Shiplap, etc.) when obvious
    - Avoid stock marketing filler ("beautiful", "stunning", "amazing"); avoid colons and dashes
    - Examples: "White Oak Barn Doors in Red Rock", "Glass Office Barn Doors in Henderson", "Custom Walk-In Closet in Summerlin"

(3) SERVICE SLUG — the ONE best match from this allowlist:
    ${validServices}
    Return the slug exactly as shown (lowercase, hyphenated).

(4) AREA SLUG — the ONE best match from this allowlist:
    ${validAreas}
    Return the slug exactly as shown. Default to "las-vegas" if you can't tell.

Respond with STRICT JSON only:
{
  "assetId": "<id of chosen cover>",
  "reason": "<one short sentence on the cover pick>",
  "title": "<the project title>",
  "serviceSlug": "<one slug from the services allowlist>",
  "areaSlug": "<one slug from the areas allowlist>"
}

The assetId MUST be one of these exact strings: ${payloadAssets.map((a) => `"${a.id}"`).join(", ")}

Photos follow.`;

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.35,
      max_tokens: 300,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            ...payloadAssets.map((a) => ({
              type: "image_url" as const,
              image_url: { url: a.url, detail: "low" as const },
            })),
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    return NextResponse.json(
      {
        ok: false,
        error: "OpenAI call failed",
        detail: `${res.status}: ${text.slice(0, 200)}`,
      },
      { status: 502 },
    );
  }

  const body = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };

  const raw = body.choices?.[0]?.message?.content ?? "";
  let parsed: {
    assetId?: unknown;
    reason?: unknown;
    title?: unknown;
    serviceSlug?: unknown;
    areaSlug?: unknown;
  };
  try {
    parsed = JSON.parse(raw) as typeof parsed;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Could not parse OpenAI response" },
      { status: 502 },
    );
  }

  const rawAssetId = typeof parsed.assetId === "string" ? parsed.assetId.trim() : "";
  const reason = typeof parsed.reason === "string" ? parsed.reason.trim() : "";
  const title = typeof parsed.title === "string" ? parsed.title.trim() : "";
  const rawServiceSlug = typeof parsed.serviceSlug === "string" ? parsed.serviceSlug.trim() : "";
  const rawAreaSlug = typeof parsed.areaSlug === "string" ? parsed.areaSlug.trim() : "";

  // Validate every string the AI returned against its allowlist so nothing
  // hallucinated leaks back to the client.
  const validAssetIds = new Set(assets.map((a) => a.id));
  const validServiceSlugs = new Set(ACTIVE_SERVICES.map((s) => s.slug));
  const validAreaSlugs = new Set<string>(ADMIN_AREA_CHOICES.map((a) => a.slug));

  const assetId = validAssetIds.has(rawAssetId) ? rawAssetId : assets[0].id;
  const serviceSlug = validServiceSlugs.has(rawServiceSlug) ? rawServiceSlug : null;
  const areaSlug = validAreaSlugs.has(rawAreaSlug) ? rawAreaSlug : "las-vegas";

  return NextResponse.json({
    ok: true,
    suggestion: {
      assetId,
      reason: reason || "AI pick.",
      title: title || null,
      serviceSlug,
      areaSlug,
    },
    tokensIn: body.usage?.prompt_tokens ?? 0,
    tokensOut: body.usage?.completion_tokens ?? 0,
  });
}
