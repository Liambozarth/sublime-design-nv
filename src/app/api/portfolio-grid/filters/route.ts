import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ACTIVE_SERVICES } from "@/content/services";
import { findArea } from "@/content/areas";

/**
 * Returns the facet options available for the filterable gallery:
 *  - services: canonical ACTIVE_SERVICES list (static, same as navbar)
 *  - areas: distinct non-null Asset.areaSlug values from published assets
 *  - materials: top ~15 most-common entries from Asset.materials[]
 *
 * Shape is simple JSON for easy client consumption. Cached 5 min since
 * the facets change only when admin publishes new work.
 */
export async function GET() {
  const publishedAssets = await db.asset.findMany({
    where: { published: true },
    select: { areaSlug: true, materials: true },
  });

  // Areas
  const areaSlugsSet = new Set<string>();
  for (const a of publishedAssets) {
    if (a.areaSlug) areaSlugsSet.add(a.areaSlug);
  }
  const areas = Array.from(areaSlugsSet)
    .sort()
    .map((slug) => ({
      slug,
      label: findArea(slug)?.name ?? slug.replace(/-/g, " "),
    }));

  // Materials: count occurrences across all published assets, take top 15
  const materialCounts = new Map<string, number>();
  for (const a of publishedAssets) {
    for (const m of a.materials ?? []) {
      const key = m.trim();
      if (!key) continue;
      materialCounts.set(key, (materialCounts.get(key) ?? 0) + 1);
    }
  }
  const materials = Array.from(materialCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([label, count]) => ({ label, count }));

  // Services: static list from content/services.ts so the chips exist
  // even on a brand-new site with no assets yet.
  const services = ACTIVE_SERVICES.map((s) => ({
    slug: s.slug,
    label: s.shortTitle,
  }));

  return NextResponse.json(
    { ok: true, services, areas, materials },
    {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    },
  );
}
