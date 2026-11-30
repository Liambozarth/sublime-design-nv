import FilterableGallery, { type FilterFacets } from "@/components/gallery/FilterableGallery";
import { ACTIVE_SERVICES } from "@/content/services";
import { db } from "@/lib/db";
import { findArea } from "@/content/areas";

export const dynamic = "force-dynamic";

async function loadFacets(): Promise<FilterFacets> {
  // Facets rendered server-side so the chip row is in the initial HTML
  // and SEO-crawlable. The FilterableGallery client component takes it
  // over from there for interactive filtering.
  try {
    const publishedAssets = await db.asset.findMany({
      where: { published: true },
      select: {
        areaSlug: true,
        materials: true,
        finish: true,
        paintColors: {
          select: { paintColor: { select: { brand: true, name: true, code: true } } },
        },
      },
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

    // Materials — top 15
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

    // Finishes — distinct Asset.finish values with counts
    const finishCounts = new Map<string, number>();
    for (const a of publishedAssets) {
      if (a.finish) finishCounts.set(a.finish, (finishCounts.get(a.finish) ?? 0) + 1);
    }
    const finishLabel = (slug: string): string => {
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
    };
    const finishes = Array.from(finishCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([slug, count]) => ({ slug, label: finishLabel(slug), count }));

    // Paint colors — top 10 across the portfolio
    const colorCounts = new Map<string, { label: string; count: number }>();
    for (const a of publishedAssets) {
      for (const link of a.paintColors ?? []) {
        const c = link.paintColor;
        if (!c) continue;
        const key = `${c.brand}:${c.code}`.toLowerCase();
        const existing = colorCounts.get(key);
        if (existing) existing.count += 1;
        else colorCounts.set(key, { label: c.name, count: 1 });
      }
    }
    const colors = Array.from(colorCounts.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 10)
      .map(([slug, { label, count }]) => ({ slug, label, count }));

    return {
      services: ACTIVE_SERVICES.map((s) => ({ slug: s.slug, label: s.shortTitle })),
      finishes,
      colors,
      areas,
      materials,
    };
  } catch {
    // Database unreachable at build time — return the static service list
    // so the page still renders.
    return {
      services: ACTIVE_SERVICES.map((s) => ({ slug: s.slug, label: s.shortTitle })),
      finishes: [],
      colors: [],
      areas: [],
      materials: [],
    };
  }
}

export const metadata = {
  title: "Photo Gallery | Sublime Design NV",
  description:
    "Browse real custom woodwork, cabinetry, and finish carpentry projects across Las Vegas, Henderson, Summerlin, and surrounding areas. Filter by service, finish, color, or neighborhood.",
};

export default async function GalleryPage() {
  const facets = await loadFacets();

  return (
    <main className="bg-white px-4 pb-20 pt-24 md:px-8">
      <section className="mx-auto max-w-7xl">
        <p className="font-ui text-sm uppercase tracking-widest text-red">Gallery</p>
        <h1 className="mt-3 text-4xl text-charcoal md:text-5xl">Photo Gallery</h1>
        <p className="mt-4 max-w-3xl text-base text-gray-mid">
          Real custom woodwork from recent projects. Browse by job, or switch to All Photos.
          Tap any photo to open it full-screen — pinch to zoom, swipe between shots.
        </p>

        <FilterableGallery facets={facets} defaultView="jobs" />
      </section>
    </main>
  );
}
