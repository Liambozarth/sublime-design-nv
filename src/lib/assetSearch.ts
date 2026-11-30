/**
 * Asset search helpers — shared between the admin asset API (Sprint 18 Phase 2)
 * and the approval flow (Phase 3). Keeps the search text denormalization formula
 * in one place so that admin writes, AI review approvals, and the SQL backfill
 * migration all stay in sync.
 */

type SearchTextInput = {
  title?: string | null;
  description?: string | null;
  location?: string | null;
  primaryServiceSlug?: string | null;
  areaSlug?: string | null;
  materials?: string[] | null;
  keywords?: string[] | null;
};

/**
 * Build the lowercased concat used by the Asset.searchText column.
 * Mirrors the backfill SQL in 20261130190000_asset_search_fields/migration.sql,
 * with keywords added (keywords didn't exist before Sprint 18, so the backfill
 * omits them; new writes include them).
 */
export function buildSearchText(input: SearchTextInput): string {
  const parts = [
    input.title ?? "",
    input.description ?? "",
    input.location ?? "",
    input.primaryServiceSlug ?? "",
    input.areaSlug ?? "",
    (input.materials ?? []).join(" "),
    (input.keywords ?? []).join(" "),
  ];
  return parts
    .join(" ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export type AssetListFilter = {
  q?: string;
  service?: string;
  context?: string;
  area?: string;
  material?: string;
  color?: string;
  kind?: "IMAGE" | "VIDEO" | "all";
  published?: "all" | "true" | "false";
  review?: "all" | "PENDING" | "APPROVED" | "REJECTED";
  orphans?: boolean;
  cursor?: string | null;
  limit?: number;
};

/**
 * Parse URL search params into an AssetListFilter.
 * Caller is responsible for authorizing — this is pure parsing.
 */
export function parseAssetListParams(searchParams: URLSearchParams): AssetListFilter {
  const limitRaw = searchParams.get("limit");
  const limitParsed = limitRaw ? Number.parseInt(limitRaw, 10) : NaN;
  const limit = Number.isFinite(limitParsed) ? Math.min(Math.max(limitParsed, 1), 100) : 48;

  const kindRaw = searchParams.get("kind");
  const kind = kindRaw === "IMAGE" || kindRaw === "VIDEO" ? kindRaw : "all";

  const publishedRaw = searchParams.get("published");
  const published =
    publishedRaw === "true" || publishedRaw === "false" ? publishedRaw : "all";

  const reviewRaw = searchParams.get("review");
  const review =
    reviewRaw === "PENDING" || reviewRaw === "APPROVED" || reviewRaw === "REJECTED"
      ? reviewRaw
      : "all";

  return {
    q: searchParams.get("q")?.trim() || undefined,
    service: searchParams.get("service")?.trim() || undefined,
    context: searchParams.get("context")?.trim() || undefined,
    area: searchParams.get("area")?.trim() || undefined,
    material: searchParams.get("material")?.trim() || undefined,
    color: searchParams.get("color")?.trim() || undefined,
    kind,
    published,
    review,
    orphans: searchParams.get("orphans") === "true",
    cursor: searchParams.get("cursor")?.trim() || null,
    limit,
  };
}
