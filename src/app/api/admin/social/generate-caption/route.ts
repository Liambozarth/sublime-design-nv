import { NextResponse } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { findService } from "@/content/services";
import { findArea } from "@/content/areas";

/**
 * POST /api/admin/social/generate-caption
 *   Generate a platform-tuned caption.
 *     - instagram: short, punchy, emoji-friendly, <= 150 words
 *     - facebook:  informative, process + materials, 100-200 words
 *     - pinterest: SEO-friendly, keyword-rich pin description
 *
 * Body: {
 *   platform: "instagram" | "facebook" | "pinterest"
 *   projectTitle: string
 *   serviceSlug?: string
 *   areaSlug?: string
 *   extraContext?: string   // Tyler's free-text notes
 * }
 *
 * Returns: { caption, hashtags }
 *
 * Sprint 21.36 — Phase 2.
 */

type Body = {
  platform?: "instagram" | "facebook" | "pinterest";
  projectTitle?: string;
  serviceSlug?: string | null;
  areaSlug?: string | null;
  extraContext?: string;
};

const SYSTEM_PROMPTS: Record<"instagram" | "facebook" | "pinterest", string> = {
  instagram: `You write Instagram captions for a Las Vegas finish carpentry company. Keep it short and punchy: 2-4 short lines, warm but professional, one emoji max, written to catch a scrolling homeowner's eye. End with ONE clear hook line. Return the caption only.`,
  facebook: `You write Facebook posts for a Las Vegas finish carpentry company. Be informative and conversational: 100-180 words, mention materials and process, speak directly to homeowners who might want this in their space. End with a soft call-to-action to request a quote. Return the caption only.`,
  pinterest: `You write Pinterest pin descriptions for a Las Vegas finish carpentry company. SEO-friendly, keyword-rich, 2-3 sentences, mention the specific service and a design style (modern, farmhouse, transitional, etc.). Return the description only.`,
};

const HASHTAG_PROMPTS: Record<"instagram" | "facebook" | "pinterest", string> = {
  instagram:
    "8-12 relevant hashtags: mix of broad (#CustomCarpentry) and local (#LasVegasHomes, #Henderson). Separate with spaces. Return the hashtags only.",
  facebook:
    "3-5 hashtags only — Facebook users dislike heavy hashtag use. Return the hashtags only.",
  pinterest:
    "5-8 Pinterest-style hashtags, SEO-focused. Return the hashtags only.",
};

async function openaiComplete(system: string, user: string): Promise<string> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY not set");
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      temperature: 0.85,
      max_tokens: 400,
    }),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}`);
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return (data.choices?.[0]?.message?.content ?? "").trim();
}

export async function POST(request: Request) {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();

  const body = (await request.json().catch(() => ({}))) as Body;
  const { platform, projectTitle, serviceSlug, areaSlug, extraContext } = body;

  if (!platform || !["instagram", "facebook", "pinterest"].includes(platform)) {
    return NextResponse.json(
      { error: "platform must be instagram | facebook | pinterest" },
      { status: 400 },
    );
  }
  if (!projectTitle?.trim()) {
    return NextResponse.json({ error: "projectTitle is required" }, { status: 400 });
  }

  const service = serviceSlug ? findService(serviceSlug) : null;
  const area = areaSlug ? findArea(areaSlug) : null;

  const userPrompt = [
    `Project: ${projectTitle}`,
    service ? `Service: ${service.shortTitle}` : null,
    area ? `Area: ${area.name}` : null,
    extraContext?.trim() ? `Context from Tyler: ${extraContext.trim()}` : null,
    "Business: Sublime Design NV — a Las Vegas finish carpentry company.",
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const [caption, hashtags] = await Promise.all([
      openaiComplete(SYSTEM_PROMPTS[platform], userPrompt),
      openaiComplete(HASHTAG_PROMPTS[platform], userPrompt),
    ]);
    return NextResponse.json({ ok: true, caption, hashtags });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
