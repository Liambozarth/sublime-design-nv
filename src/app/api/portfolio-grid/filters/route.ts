import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ACTIVE_SERVICES } from "@/content/services";
import { findArea } from "@/content/areas";

/**
 * Returns the facet options available for the filterable gallery:
 *  - services: canonical ACTIVE_SERVICES list (static, same as navbar)
 *  - finishes: distinct Asset.finish values with counts (Sprint 21)
 *  - colors:   top paint colors used on published assets (Sprint 21)
 *  - materials: top ~15 most-common entries from Asset.materials[]
 *  - areas:    distinct non-null Asset.areaSlug values from published assets
 *
 * Shape is simple JSON for easy client consumption. Cached 5 min since
 * the facets change only when admin publishes new work.
 */
export async function GET() {
  const publishedAssets = await db.asset.findMany({
    where: { published: true },
    select: {
      areaSlug: true,
      materials: true,
      finish: true,
      paintColors: { select: { paintColor: { select: { brand: true, name: true, code: true } } } },
    },
  });

  // Finishes — count usages, sort by most common
  const finishCounts = new Map<string, number>();
  for (const a of publishedAssets) {
    if (a.finish) {
      finishCounts.set(a.finish, (finishCounts.get(a.finish) ?? 0) + 1);
    }
  }
  const finishes = Array.from(finishCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([slug, count]) => ({
      slug,
      label: finishLabel(slug),
      count,
    }));

  // Paint colors — top 10 across the portfolio
  const colorCounts = new Map<string, { label: string; count: number }>();
  for (const a of publishedAssets) {
    for (const link of a.paintColors ?? []) {
      const c = link.paintColor;
      if (!c) continue;
      const key = `${c.brand}:${c.code}`.toLowerCase();
      const label = `${c.name}`;
      const existing = colorCounts.get(key);
      if (existing) existing.count += 1;
      else colorCounts.set(key, { label, count: 1 });
    }
  }
  const colors = Array.from(colorCounts.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 10)
    .map(([slug, { label, count }]) => ({ slug, label, count }));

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
    { ok: true, services, finishes, colors, areas, materials },
    {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    },
  );
}

function finishLabel(slug: string): string {
  const map: Record<string, string> = {
    "stain-grade": "Stain Grade",
    "paint-grade": "Paint Grade",
    "natural-clear": "Natural / Clear",
    matte: "Matte",
    satin: "Satin",
    gloss: "Gloss",
    mixed: "Mixed",
  };
  return map[slug] ?? slug.replace(/-/g, " ");
}
