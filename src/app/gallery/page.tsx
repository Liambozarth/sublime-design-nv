import FilterableGallery from "@/components/gallery/FilterableGallery";
import { ACTIVE_SERVICES } from "@/content/services";
import { db } from "@/lib/db";
import { findArea } from "@/content/areas";

export const dynamic = "force-dynamic";

async function loadFacets() {
  // Facets rendered server-side so the chip row is in the initial HTML
  // and SEO-crawlable. The FilterableGallery client component takes it
  // over from there for interactive filtering.
  try {
    const publishedAssets = await db.asset.findMany({
      where: { published: true },
      select: { areaSlug: true, materials: true },
    });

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

    return {
      services: ACTIVE_SERVICES.map((s) => ({ slug: s.slug, label: s.shortTitle })),
      areas,
      materials,
    };
  } catch {
    // Database unreachable at build time — return the static service list
    // so the page still renders. The chips for areas + materials populate
    // once the DB is reachable at request time.
    return {
      services: ACTIVE_SERVICES.map((s) => ({ slug: s.slug, label: s.shortTitle })),
      areas: [],
      materials: [],
    };
  }
}

export const metadata = {
  title: "Photo Gallery | Sublime Design NV",
  description:
    "Browse real custom woodwork, cabinetry, and finish carpentry projects across Las Vegas, Henderson, Summerlin, and surrounding areas. Filter by service, neighborhood, or material.",
};

export default async function GalleryPage() {
  const facets = await loadFacets();

  return (
    <main className="bg-white px-4 pb-20 pt-24 md:px-8">
      <section className="mx-auto max-w-7xl">
        <p className="font-ui text-sm uppercase tracking-widest text-red">Gallery</p>
        <h1 className="mt-3 text-4xl text-charcoal md:text-5xl">Photo Gallery</h1>
        <p className="mt-4 max-w-3xl text-base text-gray-mid">
          Real custom woodwork from recent projects. Tap any photo to open it full-screen —
          pinch to zoom in, swipe between photos.
        </p>

        <FilterableGallery facets={facets} />
      </section>
    </main>
  );
}
