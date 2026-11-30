import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";

export const maxDuration = 90;

/**
 * Finish backfill. GET returns progress; POST processes a batch.
 *
 * For each published image asset with finish IS NULL, calls OpenAI
 * GPT-4o-mini vision (cheap — ~$0.0005/photo) with the Cloudinary
 * image URL, asks for a single value from the allowlist, and saves it.
 *
 * The AI classifier cannot write anything other than an allowlisted
 * slug — raw output is normalized + checked and dropped if it doesn't
 * match. That keeps the filter chip row clean.
 *
 * Sprint 21.
 */

const VALID_FINISHES = [
  "stain-grade",
  "paint-grade",
  "natural-clear",
  "matte",
  "satin",
  "gloss",
  "mixed",
] as const;

const VALID_SET = new Set<string>(VALID_FINISHES);

const PROMPT = `You are tagging interior-woodwork photos for a Las Vegas custom carpentry contractor. Pick the SINGLE best finish tag for the primary woodwork in this photo from this list:

- stain-grade: wood grain is clearly visible under a tinted stain
- paint-grade: solid painted wood or MDF with no visible grain
- natural-clear: raw or bare wood with only a clear topcoat
- matte: matte or flat finish is the dominant characteristic
- satin: satin sheen is the dominant characteristic
- gloss: high-gloss finish is the dominant characteristic
- mixed: two or more distinctly different finishes in one photo

Respond with STRICT JSON only: {"finish":"<one tag from the list>"} or {"finish":null} if you cannot tell with reasonable confidence.`;

async function classifyFinish(imageUrl: string): Promise<string | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not set");

  // Cloudinary auto-optimize for a smaller payload — classifier doesn't
  // need full resolution to pick a finish.
  const compact = imageUrl.includes("/image/upload/")
    ? imageUrl.replace("/image/upload/", "/image/upload/c_limit,w_768,q_auto,f_auto/")
    : imageUrl;

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0,
      max_tokens: 40,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: PROMPT },
            { type: "image_url", image_url: { url: compact, detail: "low" } },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`OpenAI ${res.status}: ${text.slice(0, 160)}`);
  }

  const body = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const raw = body.choices?.[0]?.message?.content ?? "";
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as { finish?: unknown };
    if (!parsed.finish || typeof parsed.finish !== "string") return null;
    const slug = parsed.finish.trim().toLowerCase();
    return VALID_SET.has(slug) ? slug : null;
  } catch {
    return null;
  }
}

/**
 * GET /api/admin/assets/backfill-finishes
 * Returns progress counters for the UI card.
 */
export async function GET() {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();
  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { ok: false, error: "DATABASE_URL is not configured." },
      { status: 503 },
    );
  }

  const [publishedTotal, publishedTagged, total, tagged] = await Promise.all([
    db.asset.count({ where: { published: true, kind: "IMAGE" } }),
    db.asset.count({ where: { published: true, kind: "IMAGE", finish: { not: null } } }),
    db.asset.count({ where: { kind: "IMAGE" } }),
    db.asset.count({ where: { kind: "IMAGE", finish: { not: null } } }),
  ]);

  return NextResponse.json({
    ok: true,
    total,
    tagged,
    missing: total - tagged,
    publishedTotal,
    publishedTagged,
    publishedMissing: publishedTotal - publishedTagged,
  });
}

/**
 * POST /api/admin/assets/backfill-finishes?limit=20&force=false
 * Processes one batch. Loops are driven from the client card.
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

  const url = new URL(req.url);
  const limitRaw = parseInt(url.searchParams.get("limit") ?? "20", 10);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 40) : 20;
  const force = url.searchParams.get("force") === "true";

  // Pull a batch of published image assets needing finish tags.
  const batch = await db.asset.findMany({
    where: {
      published: true,
      kind: "IMAGE",
      ...(force ? {} : { finish: null }),
    },
    orderBy: { id: "asc" },
    take: limit,
    select: { id: true, secureUrl: true, publicId: true, aiSuggestions: true },
  });

  let processed = 0;
  let skipped = 0;
  let failed = 0;
  const failures: { id: string; error: string }[] = [];

  for (const asset of batch) {
    try {
      // Reuse an existing AI suggestion for finish when it's already in the allowlist.
      // Saves an OpenAI call and keeps results consistent with analyze.
      let finish: string | null = null;
      const ai = asset.aiSuggestions as { finish?: unknown } | null;
      if (ai && typeof ai.finish === "string") {
        const cached = ai.finish.trim().toLowerCase();
        if (VALID_SET.has(cached)) finish = cached;
      }
      if (!finish) {
        finish = await classifyFinish(asset.secureUrl);
      }
      if (!finish) {
        skipped += 1;
        continue;
      }
      await db.asset.update({
        where: { id: asset.id },
        data: { finish },
      });
      processed += 1;
    } catch (err) {
      failed += 1;
      failures.push({
        id: asset.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Remaining count after this batch
  const remaining = await db.asset.count({
    where: {
      published: true,
      kind: "IMAGE",
      ...(force ? {} : { finish: null }),
    },
  });

  return NextResponse.json({
    ok: true,
    processed,
    skipped,
    failed,
    failures,
    remaining,
  });
}
