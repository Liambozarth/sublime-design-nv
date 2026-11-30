/**
 * AI-powered blog-post generator.
 *
 * Given a cluster of related SDNV assets (e.g. all White Oak Kitchen
 * cabinet photos, or all Henderson Feature Walls), produce a long-form
 * SEO article that includes:
 *   - Title, slug, SEO title, meta description
 *   - 500-900-word body in Markdown
 *   - Natural inline photo embeds via ![caption](assetPublicId) syntax
 *   - Internal link anchors to /services/[slug], /gallery?service=...,
 *     /areas/[slug], and specific /projects/[slug] pages when referenced
 *
 * Sprint 20.
 */

import type { Asset, PrismaClient } from "@prisma/client";
import { slugify } from "@/lib/seo";
import { findService } from "@/content/services";
import { findArea } from "@/content/areas";

type PrismaLike = Pick<PrismaClient, "asset" | "blogPost">;

const OPENAI_CHAT_URL = "https://api.openai.com/v1/chat/completions";
const MODEL = "gpt-4o";

export type BlogPromptKey =
  | "service-area"       // "Custom Walnut Cabinets in Henderson" — service × area intersection
  | "service-roundup"    // "12 Custom Kitchen Cabinet Projects Across Las Vegas"
  | "area-portfolio"     // "Finish Carpentry Work in Summerlin: A Portfolio"
  | "project-spotlight"; // "Inside the Smith Residence White Oak Island Build"

export type GeneratorInput = {
  promptKey: BlogPromptKey;
  assets: Pick<
    Asset,
    | "id"
    | "publicId"
    | "title"
    | "description"
    | "alt"
    | "primaryServiceSlug"
    | "areaSlug"
    | "location"
    | "materials"
    | "keywords"
  >[];
  serviceSlug?: string | null;
  areaSlug?: string | null;
  projectTitle?: string | null;
};

export type GeneratorOutput = {
  title: string;
  slug: string;
  excerpt: string;
  seoTitle: string;
  seoDescription: string;
  bodyMarkdown: string;
  featuredAssetId: string | null;
  orderedAssetIds: string[];
  tokensIn: number;
  tokensOut: number;
  model: string;
};

type RawResponse = {
  title?: unknown;
  slug?: unknown;
  excerpt?: unknown;
  seoTitle?: unknown;
  seoDescription?: unknown;
  bodyMarkdown?: unknown;
  featuredPublicId?: unknown;
  orderedPublicIds?: unknown;
};

function asString(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function asStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => (typeof x === "string" ? x.trim() : "")).filter(Boolean);
}

function stripFence(raw: string): string {
  const fenced = raw.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return fenced?.[1] ?? raw.trim();
}

function buildAssetManifest(
  assets: GeneratorInput["assets"],
): Array<{
  publicId: string;
  title: string | null;
  alt: string | null;
  description: string | null;
  service: string | null;
  area: string | null;
  location: string | null;
  materials: string[];
  keywords: string[];
}> {
  return assets.map((a) => ({
    publicId: a.publicId,
    title: a.title,
    alt: a.alt,
    description: a.description,
    service: a.primaryServiceSlug,
    area: a.areaSlug,
    location: a.location,
    materials: a.materials ?? [],
    keywords: a.keywords ?? [],
  }));
}

function buildPrompt(input: GeneratorInput): string {
  const serviceLabel = input.serviceSlug
    ? findService(input.serviceSlug)?.shortTitle ?? input.serviceSlug
    : null;
  const areaLabel = input.areaSlug
    ? findArea(input.areaSlug)?.name ?? input.areaSlug
    : null;

  let topicLine = "";
  switch (input.promptKey) {
    case "service-area":
      topicLine =
        serviceLabel && areaLabel
          ? `Custom ${serviceLabel} projects in ${areaLabel} (Las Vegas metro).`
          : `Custom woodwork projects across the Las Vegas metro.`;
      break;
    case "service-roundup":
      topicLine = serviceLabel
        ? `A portfolio roundup of recent ${serviceLabel} projects across Las Vegas.`
        : `A portfolio roundup of recent custom woodwork across Las Vegas.`;
      break;
    case "area-portfolio":
      topicLine = areaLabel
        ? `A portfolio of finish carpentry work completed in ${areaLabel}.`
        : `A portfolio of finish carpentry work across the Las Vegas metro.`;
      break;
    case "project-spotlight":
      topicLine = input.projectTitle
        ? `A single-project deep dive: ${input.projectTitle}.`
        : `A single-project deep dive on a recent Sublime Design NV build.`;
      break;
  }

  const manifest = buildAssetManifest(input.assets);

  return `You are the lead copywriter for Sublime Design NV LLC — a custom woodwork, cabinetry, and finish carpentry contractor serving Las Vegas, Henderson, Summerlin, and surrounding neighborhoods.

Write a long-form SEO blog post that reads like it was written by the owner reflecting on completed work. Natural, specific, confident, no AI tells.

TOPIC: ${topicLine}

TARGET AUDIENCE
  Homeowners in Las Vegas searching Google for custom carpentry, cabinets, and finish work. They're serious buyers — $20k+ project budgets — and they want proof of craft.

SEO GOALS
  Rank for long-tail queries that pair the service${serviceLabel ? ` (${serviceLabel})` : ""}${areaLabel ? ` with the neighborhood (${areaLabel})` : ""} with intent words: "custom", "near me", "cost", "contractor", "ideas", "designs", "builder".

WRITING RULES
  - 500-900 words of body (bodyMarkdown)
  - Second person ("you"), warm but authoritative
  - Weave in material details, build techniques, and decisions actually visible in the asset manifest
  - Natural keyword density — use the terms a buyer would type, but no stuffing
  - At least one anchor link to /services/${input.serviceSlug ?? "cabinets"} and (if an area is set) /areas/${input.areaSlug ?? "henderson"}
  - At least 2 embedded photos using this EXACT syntax: ![one-line descriptive caption](PUBLIC_ID) where PUBLIC_ID is the Cloudinary public id from the asset manifest below
  - End with a short CTA paragraph inviting a free quote, with the anchor [get a free quote](/quote)
  - Use Markdown headings (##) for 2-3 sections

SEO FIELDS
  title             60-70 chars, pattern "Primary Keyword | Sublime Design NV" is acceptable but prefer something more editorial
  slug              lowercase, hyphenated, no stopwords, <=70 chars
  excerpt           1-2 sentences, under 160 chars — this becomes the meta description if seoDescription is blank
  seoTitle          optional separate SEO title if different from the display title
  seoDescription    meta description, 140-160 chars, keyword-rich but reads naturally
  featuredPublicId  the ONE best asset publicId from the manifest to use as hero
  orderedPublicIds  array of 3-8 publicIds from the manifest, in the order they should appear on the page gallery

ASSET MANIFEST (choose embeds + hero from these):
${JSON.stringify(manifest, null, 2)}

OUTPUT FORMAT — STRICT JSON, no markdown wrapping, exactly matching:
{
  "title": "...",
  "slug": "...",
  "excerpt": "...",
  "seoTitle": "...",
  "seoDescription": "...",
  "bodyMarkdown": "...",
  "featuredPublicId": "...",
  "orderedPublicIds": ["...", "..."]
}`;
}

/**
 * Call GPT-4o with the composed prompt and return the parsed article fields.
 * Throws on configuration or API failure; caller handles.
 */
export async function generateBlogPostContent(
  input: GeneratorInput,
): Promise<GeneratorOutput> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not set");
  if (input.assets.length === 0) throw new Error("Need at least one asset to generate a post");

  const prompt = buildPrompt(input);

  const res = await fetch(OPENAI_CHAT_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.65,
      max_tokens: 2400,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`OpenAI chat failed (${res.status}): ${text.slice(0, 200)}`);
  }

  const body = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };

  const content = body.choices?.[0]?.message?.content ?? "";
  if (!content) throw new Error("OpenAI returned empty content");

  let parsed: RawResponse;
  try {
    parsed = JSON.parse(stripFence(content)) as RawResponse;
  } catch {
    throw new Error("Could not parse OpenAI JSON response");
  }

  const title = asString(parsed.title);
  if (!title) throw new Error("Generated post missing title");

  const slugCandidate = asString(parsed.slug) || title;
  const slug = slugify(slugCandidate).slice(0, 80);

  const bodyMarkdown = asString(parsed.bodyMarkdown);
  if (!bodyMarkdown) throw new Error("Generated post missing body");

  // Validate ordered publicIds + featured against the manifest, so GPT can't
  // reference assets that don't exist (or belong to another contractor).
  const validPublicIds = new Set(input.assets.map((a) => a.publicId));
  const orderedPublicIds = asStringArray(parsed.orderedPublicIds).filter((p) =>
    validPublicIds.has(p),
  );
  const featuredPublicIdRaw = asString(parsed.featuredPublicId);
  const featuredPublicId = validPublicIds.has(featuredPublicIdRaw)
    ? featuredPublicIdRaw
    : orderedPublicIds[0] ?? input.assets[0]?.publicId ?? null;

  // Map public ids → asset ids
  const publicIdToAssetId = new Map(input.assets.map((a) => [a.publicId, a.id]));
  const orderedAssetIds = orderedPublicIds
    .map((pid) => publicIdToAssetId.get(pid))
    .filter((id): id is string => Boolean(id));
  const featuredAssetId = featuredPublicId
    ? publicIdToAssetId.get(featuredPublicId) ?? null
    : null;

  const excerpt = asString(parsed.excerpt) || null;
  const seoTitle = asString(parsed.seoTitle) || title;
  const seoDescription =
    asString(parsed.seoDescription) || excerpt || `${title} — Sublime Design NV`;

  return {
    title,
    slug,
    excerpt: excerpt ?? "",
    seoTitle,
    seoDescription,
    bodyMarkdown,
    featuredAssetId,
    orderedAssetIds,
    tokensIn: body.usage?.prompt_tokens ?? 0,
    tokensOut: body.usage?.completion_tokens ?? 0,
    model: MODEL,
  };
}

/**
 * Simple cluster-picker: given a serviceSlug and/or areaSlug, pulls up to
 * `max` published image Assets that match. Used by the admin generate
 * endpoint to assemble the input bundle.
 */
export async function pickClusterAssets(
  db: PrismaLike,
  filter: { serviceSlug?: string | null; areaSlug?: string | null; projectId?: string | null; max?: number },
): Promise<GeneratorInput["assets"]> {
  const max = filter.max ?? 12;
  const where: Record<string, unknown> = {
    published: true,
    kind: "IMAGE",
  };
  if (filter.serviceSlug) where.primaryServiceSlug = filter.serviceSlug;
  if (filter.areaSlug) where.areaSlug = filter.areaSlug;
  if (filter.projectId) {
    where.projectLinks = { some: { projectId: filter.projectId } };
  }

  return db.asset.findMany({
    where,
    orderBy: [
      { publishedAt: { sort: "desc", nulls: "last" } },
      { id: "desc" },
    ],
    take: max,
    select: {
      id: true,
      publicId: true,
      title: true,
      description: true,
      alt: true,
      primaryServiceSlug: true,
      areaSlug: true,
      location: true,
      materials: true,
      keywords: true,
    },
  });
}

/**
 * Ensure the final slug is unique in the BlogPost table. If a post with
 * the candidate slug exists, append "-2", "-3", etc.
 */
export async function uniqueBlogSlug(
  db: PrismaLike,
  candidate: string,
): Promise<string> {
  let slug = candidate;
  let n = 2;
  while (await db.blogPost.findUnique({ where: { slug } })) {
    slug = `${candidate}-${n}`;
    n += 1;
    if (n > 50) throw new Error("Could not generate a unique slug");
  }
  return slug;
}
