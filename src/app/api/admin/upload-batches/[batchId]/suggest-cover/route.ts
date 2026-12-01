import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";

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
  const prompt = `You are picking the lead "cover" shot for a custom-carpentry project portfolio card at Sublime Design NV, a Las Vegas finish carpentry contractor.

The cover is what potential clients see FIRST on the website. Pick the single best shot from the ${assets.length} ${videoCount > 0 ? `media items (${assets.length - videoCount} photos + ${videoCount} video poster frames)` : "photos"} below.${videoCount > 0 ? " VIDEOS are shown to you as their first-frame poster — pick a video only when that first frame beats every photo." : ""}

Judge by:
1. Is the finished work the clear subject? (reject shots that are mostly empty room, bare drywall, in-progress scaffolding, or tool piles)
2. Composition — centered, uncluttered, clean background, flattering angle
3. Lighting — bright and even, not blown out, not in shadow
4. Zoom level — far enough to show context (whole wall, whole room, whole feature) but close enough to see the craft
5. Scale/impact — would this stop a homeowner scrolling?
6. Status — prefer FINISHED, STYLED shots over mid-install or progress

Each photo is tagged with its asset ID (I'll show them in order below). Respond with STRICT JSON only:
{"assetId": "<the id of the chosen photo>", "reason": "<one short sentence explaining the pick>"}

The assetId MUST be one of these exact strings: ${payloadAssets.map((a) => `"${a.id}"`).join(", ")}

Photos follow (in order of asset IDs above).`;

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.2,
      max_tokens: 120,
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
  let parsed: { assetId?: unknown; reason?: unknown };
  try {
    parsed = JSON.parse(raw) as { assetId?: unknown; reason?: unknown };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Could not parse OpenAI response" },
      { status: 502 },
    );
  }

  const assetId = typeof parsed.assetId === "string" ? parsed.assetId.trim() : "";
  const reason = typeof parsed.reason === "string" ? parsed.reason.trim() : "";

  // Make sure the returned ID is one we sent — GPT shouldn't hallucinate.
  const validAssetIds = new Set(assets.map((a) => a.id));
  if (!validAssetIds.has(assetId)) {
    // Fall back to the first asset as a safety net
    return NextResponse.json({
      ok: true,
      suggestion: {
        assetId: assets[0].id,
        reason: "AI returned an unknown ID — defaulting to first photo.",
      },
      tokensIn: body.usage?.prompt_tokens ?? 0,
      tokensOut: body.usage?.completion_tokens ?? 0,
    });
  }

  return NextResponse.json({
    ok: true,
    suggestion: { assetId, reason },
    tokensIn: body.usage?.prompt_tokens ?? 0,
    tokensOut: body.usage?.completion_tokens ?? 0,
  });
}
