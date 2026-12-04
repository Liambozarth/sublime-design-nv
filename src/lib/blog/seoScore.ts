/**
 * Heuristic SEO quality scoring for blog posts.
 *
 * Not a Google score — just a readable scan of the stuff that
 * actually matters for search-friendly carpentry content:
 *   - Word count is in the sweet spot
 *   - At least one <h2> and multiple <h3> sections
 *   - Enough internal links (/services/*, /areas/*, /projects/*)
 *   - Enough photos, all with captions
 *   - SEO title + meta description are set
 *
 * Returns a 0-5 score plus a list of flags so the admin UI can
 * show green/yellow/red at a glance.
 *
 * Sprint 21.38.
 */

export type SeoAudit = {
  score: 0 | 1 | 2 | 3 | 4 | 5;
  wordCount: number;
  headingH2: number;
  headingH3: number;
  internalLinks: number;
  externalLinks: number;
  photoEmbeds: number;
  photosMissingCaption: number;
  hasSeoTitle: boolean;
  hasSeoDescription: boolean;
  flags: Array<{ kind: "ok" | "warn" | "bad"; label: string }>;
};

export function auditBlogSeo(input: {
  bodyMarkdown: string;
  seoTitle: string | null;
  seoDescription: string | null;
}): SeoAudit {
  const body = input.bodyMarkdown ?? "";

  const text = body
    .replace(/```[\s\S]*?```/g, "") // strip code fences
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "") // strip inline image syntax
    .replace(/[#*>_`]/g, " ");
  const words = text
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean);
  const wordCount = words.length;

  const headingH2 = (body.match(/^##\s+/gm) ?? []).length;
  const headingH3 = (body.match(/^###\s+/gm) ?? []).length;

  // Markdown-style links
  const links = Array.from(
    body.matchAll(/\[[^\]]+\]\(([^)]+)\)/g),
    (m) => m[1],
  );
  // Exclude ![photo](publicId) syntax — publicIds don't start with / or http.
  const isLinkish = (href: string) =>
    href.startsWith("/") || href.startsWith("http://") || href.startsWith("https://");
  const linkish = links.filter(isLinkish);
  const internalLinks = linkish.filter(
    (h) =>
      h.startsWith("/") &&
      (h.startsWith("/services") ||
        h.startsWith("/areas") ||
        h.startsWith("/projects") ||
        h.startsWith("/gallery") ||
        h.startsWith("/quote")),
  ).length;
  const externalLinks = linkish.filter(
    (h) => h.startsWith("http") && !h.includes("sublimedesignnv.com"),
  ).length;

  // Inline photo embeds: ![caption](publicId) — publicIds don't begin
  // with / or http. Count all embed-shaped tokens, and count those
  // whose caption is empty/whitespace.
  const embedTokens = Array.from(body.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g));
  const photoEmbeds = embedTokens.filter(
    (m) => !isLinkish(m[2]),
  ).length;
  const photosMissingCaption = embedTokens.filter(
    (m) => !isLinkish(m[2]) && !m[1].trim(),
  ).length;

  const hasSeoTitle = Boolean(input.seoTitle && input.seoTitle.trim().length > 0);
  const hasSeoDescription = Boolean(
    input.seoDescription && input.seoDescription.trim().length > 0,
  );

  const flags: SeoAudit["flags"] = [];

  // Word count — 450 is our floor
  if (wordCount >= 600) flags.push({ kind: "ok", label: `${wordCount} words` });
  else if (wordCount >= 450)
    flags.push({ kind: "warn", label: `${wordCount} words (aim for 600+)` });
  else flags.push({ kind: "bad", label: `${wordCount} words — too thin` });

  // Headings
  if (headingH2 >= 2)
    flags.push({ kind: "ok", label: `${headingH2} H2 sections` });
  else if (headingH2 === 1)
    flags.push({ kind: "warn", label: "Only 1 H2 — add more" });
  else flags.push({ kind: "bad", label: "No H2 headings" });

  // Internal links
  if (internalLinks >= 3)
    flags.push({ kind: "ok", label: `${internalLinks} internal links` });
  else if (internalLinks >= 1)
    flags.push({ kind: "warn", label: `${internalLinks} internal links — add more` });
  else flags.push({ kind: "bad", label: "No internal links" });

  // Photos
  if (photoEmbeds >= 3)
    flags.push({ kind: "ok", label: `${photoEmbeds} photos` });
  else if (photoEmbeds >= 1)
    flags.push({ kind: "warn", label: `${photoEmbeds} photos — add more` });
  else flags.push({ kind: "bad", label: "No photos" });

  if (photosMissingCaption > 0) {
    flags.push({
      kind: "warn",
      label: `${photosMissingCaption} photo${photosMissingCaption === 1 ? "" : "s"} missing captions`,
    });
  }

  if (!hasSeoTitle) flags.push({ kind: "warn", label: "No SEO title override" });
  if (!hasSeoDescription)
    flags.push({ kind: "warn", label: "No SEO description" });

  // Score: subtract 1 for each bad, half-point for each warn, capped 0-5.
  const bads = flags.filter((f) => f.kind === "bad").length;
  const warns = flags.filter((f) => f.kind === "warn").length;
  const raw = 5 - bads - warns * 0.5;
  const score = Math.max(0, Math.min(5, Math.round(raw))) as 0 | 1 | 2 | 3 | 4 | 5;

  return {
    score,
    wordCount,
    headingH2,
    headingH3,
    internalLinks,
    externalLinks,
    photoEmbeds,
    photosMissingCaption,
    hasSeoTitle,
    hasSeoDescription,
    flags,
  };
}
