import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";
import { findService } from "@/content/services";
import { findArea } from "@/content/areas";

type Params = { params: { id: string } };

export const maxDuration = 45;

/**
 * POST /api/admin/projects/[id]/suggest-title
 *   Uses GPT-4o-mini to draft an SEO-friendly public project title from
 *   the project's category + area + location + materials visible in
 *   linked assets. Cheap (~$0.001).
 *
 *   Returns { title, alternates: [t2, t3] } — Brandon can accept the
 *   main one or pick an alternate.
 *
 * Sprint 21.10.
 */
export async function POST(req: NextRequest, { params }: Params) {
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

  // Allow the client to pass an override service/area if they just changed
  // them in the form but haven't saved yet.
  const body = (await req.json().catch(() => ({}))) as {
    serviceSlug?: string | null;
    areaSlug?: string | null;
    location?: string | null;
  };

  const project = await db.project.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      title: true,
      serviceSlug: true,
      areaSlug: true,
      location: true,
      internalTitle: true,
      internalClient: true,
      internalAddress: true,
      assets: {
        take: 8,
        orderBy: { position: "asc" },
        select: {
          asset: {
            select: {
              materials: true,
              finish: true,
              title: true,
              description: true,
            },
          },
        },
      },
    },
  });

  if (!project) {
    return NextResponse.json({ ok: false, error: "Project not found" }, { status: 404 });
  }

  const serviceSlug = body.serviceSlug ?? project.serviceSlug;
  const areaSlug = body.areaSlug ?? project.areaSlug;
  const location = body.location ?? project.location;

  const service = serviceSlug ? findService(serviceSlug) : null;
  const area = areaSlug ? findArea(areaSlug) : null;

  const serviceLabel = service?.shortTitle ?? serviceSlug ?? "Custom Woodwork";
  const areaLabel = area?.name ?? areaSlug ?? null;
  const locationLabel = location?.trim() || null;

  // Gather distinct materials + finishes from the linked assets
  const materialSet = new Set<string>();
  const finishSet = new Set<string>();
  for (const link of project.assets) {
    for (const m of link.asset.materials ?? []) materialSet.add(m.trim());
    if (link.asset.finish) finishSet.add(link.asset.finish);
  }
  const materials = Array.from(materialSet).slice(0, 6);
  const finishes = Array.from(finishSet).slice(0, 3);

  const prompt = `You write SEO-friendly, natural, confident titles for finished-carpentry portfolio projects at Sublime Design NV (Las Vegas, NV).

GOAL: generate ONE great pretty title plus two shorter alternates for a project's public portfolio page.

RULES:
  - 4-9 words, title case
  - Must include the type of work (Service) and the location (either the neighborhood name or the city)
  - When a standout material or finish is listed below, weave it in naturally (e.g. "White Oak", "Walnut", "Stain Grade")
  - Avoid stock marketing filler ("beautiful", "stunning", "amazing", "custom" as a lazy adjective)
  - Avoid dashes (—) and colons in the title
  - Prefer specific nouns and ONE adjective that names the material or finish
  - DO NOT include the client name, the admin nickname, or the street address — those are private
  - Three distinct titles — vary the structure

PROJECT CONTEXT:
  Service / Category: ${serviceLabel}
  Area: ${areaLabel ?? "Las Vegas"}
  Specific Location: ${locationLabel ?? "—"}
  Materials visible in photos: ${materials.length ? materials.join(", ") : "—"}
  Finish style: ${finishes.length ? finishes.join(", ") : "—"}

Respond with STRICT JSON only:
{
  "title": "Primary suggested title",
  "alternates": ["Shorter alternate 1", "Shorter alternate 2"]
}`;

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.45,
      max_tokens: 200,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    return NextResponse.json(
      { ok: false, error: `OpenAI ${res.status}: ${text.slice(0, 180)}` },
      { status: 502 },
    );
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const raw = data.choices?.[0]?.message?.content ?? "";

  let parsed: { title?: unknown; alternates?: unknown };
  try {
    parsed = JSON.parse(raw) as { title?: unknown; alternates?: unknown };
  } catch {
    return NextResponse.json(
      { ok: false, error: "AI returned invalid JSON" },
      { status: 502 },
    );
  }

  const title =
    typeof parsed.title === "string" && parsed.title.trim()
      ? parsed.title.trim()
      : null;
  const alternates = Array.isArray(parsed.alternates)
    ? parsed.alternates
        .map((a) => (typeof a === "string" ? a.trim() : ""))
        .filter(Boolean)
        .slice(0, 3)
    : [];

  if (!title) {
    return NextResponse.json(
      { ok: false, error: "AI returned no title" },
      { status: 502 },
    );
  }

  return NextResponse.json({
    ok: true,
    title,
    alternates,
    tokensIn: data.usage?.prompt_tokens ?? 0,
    tokensOut: data.usage?.completion_tokens ?? 0,
  });
}
