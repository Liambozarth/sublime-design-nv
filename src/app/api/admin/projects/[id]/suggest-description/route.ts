import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";
import { findService } from "@/content/services";
import { findArea } from "@/content/areas";

type Params = { params: { id: string } };

export const maxDuration = 45;

/**
 * POST /api/admin/projects/[id]/suggest-description
 *   Uses GPT-4o-mini to draft a 2-3 sentence public project description.
 *   Returns { description, alternates: [d2] }.
 *
 *   Private label fields (internalTitle / client / address) are NEVER
 *   sent to the model.
 *
 * Sprint 21.12.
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

  const body = (await req.json().catch(() => ({}))) as {
    title?: string | null;
    serviceSlug?: string | null;
    areaSlug?: string | null;
    location?: string | null;
  };

  const project = await db.project.findUnique({
    where: { id: params.id },
    select: {
      title: true,
      serviceSlug: true,
      areaSlug: true,
      location: true,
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

  const title = body.title ?? project.title;
  const serviceSlug = body.serviceSlug ?? project.serviceSlug;
  const areaSlug = body.areaSlug ?? project.areaSlug;
  const location = body.location ?? project.location;

  const service = serviceSlug ? findService(serviceSlug) : null;
  const area = areaSlug ? findArea(areaSlug) : null;

  const serviceLabel = service?.shortTitle ?? serviceSlug ?? "Custom Woodwork";
  const areaLabel = area?.name ?? areaSlug ?? "Las Vegas";
  const locationLabel = location?.trim() || null;

  const materialSet = new Set<string>();
  const finishSet = new Set<string>();
  const assetTitles: string[] = [];
  for (const link of project.assets) {
    for (const m of link.asset.materials ?? []) materialSet.add(m.trim());
    if (link.asset.finish) finishSet.add(link.asset.finish);
    if (link.asset.title) assetTitles.push(link.asset.title);
  }
  const materials = Array.from(materialSet).slice(0, 6);
  const finishes = Array.from(finishSet).slice(0, 3);

  const prompt = `You write short, confident project descriptions for the public portfolio at Sublime Design NV, a Las Vegas finish-carpentry contractor.

GOAL: 2-3 sentences about THIS project, written in the owner's voice, that reads naturally on a portfolio page and helps the project rank for local search.

RULES:
  - 2-3 sentences total, 40-70 words
  - Sentence 1 names the work (service), the material or finish, and the area
  - Sentence 2 mentions a concrete detail about the build (something you'd actually notice in the photos — e.g. mitered corners, waterfall edges, stain grade, matte finish, custom pulls, built-in lighting)
  - Optional sentence 3: who it's good for, or where it fits best
  - Confident and specific. Avoid stock marketing filler ("beautiful", "stunning", "amazing", "truly", "elevate", "space", "aesthetic")
  - No dashes (—) or colons at mid-sentence
  - NEVER mention the client, admin nickname, or street address
  - NEVER invent facts that aren't in the context — if a material isn't listed, don't make one up
  - Second person ("you" / "your") OR third person is fine; no first person ("we")

PROJECT CONTEXT:
  Public Title: ${title}
  Service / Category: ${serviceLabel}
  Area: ${areaLabel}
  Specific Location: ${locationLabel ?? "—"}
  Materials visible: ${materials.length ? materials.join(", ") : "not specified"}
  Finish: ${finishes.length ? finishes.join(", ") : "not specified"}

Respond with STRICT JSON only:
{
  "description": "Primary suggested description (2-3 sentences)",
  "alternates": ["One shorter 2-sentence alternate"]
}`;

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.5,
      max_tokens: 400,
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

  let parsed: { description?: unknown; alternates?: unknown };
  try {
    parsed = JSON.parse(raw) as { description?: unknown; alternates?: unknown };
  } catch {
    return NextResponse.json(
      { ok: false, error: "AI returned invalid JSON" },
      { status: 502 },
    );
  }

  const description =
    typeof parsed.description === "string" && parsed.description.trim()
      ? parsed.description.trim()
      : null;
  const alternates = Array.isArray(parsed.alternates)
    ? parsed.alternates
        .map((a) => (typeof a === "string" ? a.trim() : ""))
        .filter(Boolean)
        .slice(0, 2)
    : [];

  if (!description) {
    return NextResponse.json(
      { ok: false, error: "AI returned no description" },
      { status: 502 },
    );
  }

  return NextResponse.json({
    ok: true,
    description,
    alternates,
    tokensIn: data.usage?.prompt_tokens ?? 0,
    tokensOut: data.usage?.completion_tokens ?? 0,
  });
}
